import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Cover, Icon } from './library.jsx'
import { Home, Statistics } from './dashboard.jsx'
import { Profile } from './account.jsx'
import { Friends } from './circle.jsx'
import { WeekBars, duration, lastSevenDays } from './book-page.jsx'

const journalViews = [['all', 'All'], ['quotes', 'Quotes'], ['notes', 'Notes'], ['reviews', 'Reviews'], ['sessions', 'Sessions']]
const pageSize = 40

// Everything the reader wrote or did, newest first. Quotes and reviews carry no date.
function journalEntries({ books, items, favorites }, passages, sessions) {
  const byId = new Map(books.map(book => [book.id, book]))
  const dated = [
    ...items.map(item => ({ ...item, kind: item.mode, time: Number(new Date(item.date)) || 0 })),
    ...sessions.map(row => ({ ...row, kind: 'session', book: row.book_id, time: Number(new Date(row.logged_at)) || 0 })),
  ].map(item => ({ ...item, key: item.kind + ':' + item.id, book: byId.get(item.book) }))
    .filter(item => item.book).sort((a, b) => b.time - a.time)
  const fromReader = passages.map(item => ({
    kind: 'passage', key: 'passage:' + item.key, body: item.label, passage: item,
    book: books.find(book => book.files?.some(file => file.id === item.id)) || { title: item.title, author: item.author },
  }))
  const quotes = books.flatMap(book => (book.quotes || '').split('\n').flatMap((body, index) => body.trim() ?
    [{ kind: 'quotes', key: `quote:${book.id}:${index}`, body, book, index, marked: favorites.includes(book.id + ':' + index) }] : []))
  const reviews = books.filter(book => book.review?.trim())
    .map(book => ({ kind: 'reviews', key: 'review:' + book.id, body: book.review, book }))
  return [...dated, ...fromReader, ...quotes, ...reviews]
}

function dayName(time, locale) {
  const start = date => new Date(date).setHours(0, 0, 0, 0)
  const ago = Math.round((start(Date.now()) - start(time)) / 86400000)
  const name = ago === 0 || ago === 1 ? new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-ago, 'day') :
    new Date(time).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long',
      ...(new Date(time).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
  return name[0].toLocaleUpperCase(locale) + name.slice(1)
}

function Entry({ entry, actions }) {
  const { t, locale } = actions
  const { kind, book, body } = entry
  const clock = entry.time ? new Date(entry.time).toLocaleTimeString(locale, { timeStyle: 'short' }) : ''
  const label = kind === 'session' ? t('Read for') + ' ' + duration(Number(entry.duration_seconds) || 0) :
    t({ quotes: 'Quote', passage: 'From the reader', notes: 'Note', reviews: 'Review', history: 'Progress' }[kind])
  const page = kind === 'session' ? +entry.end_page : kind === 'history' ? +entry.progress : 0
  const open = book.id ? () => actions.details(book.id) : () => actions.openPassage(entry.passage)
  return <article className="journalEntry">
    <button type="button" className="journalCover" aria-label={book.title} onClick={open}>
      <Cover book={book} sampleIndex={book.id ? actions.sampleIndex(book) : -1} />
    </button>
    <div>
      <small>{[label, clock].filter(Boolean).join(' · ')}</small>
      <strong translate="no">{book.title}</strong>
      {kind === 'quotes' || kind === 'passage' ? <blockquote>{body}</blockquote> : body ? <p>{body}</p> :
        <p>{[kind === 'history' && t(entry.status), page > 0 && t('Page ' + page)].filter(Boolean).join(' · ')}</p>}
      {kind === 'reviews' && +book.rating > 0 && <p aria-label={`${t('Rating')}: ${book.rating} / 5`}>★ {Number(book.rating).toLocaleString(locale)}</p>}
      {kind === 'passage' && <button type="button" className="bookLink" onClick={() => actions.openPassage(entry.passage)}>{t('Open in reader')}</button>}
      {kind === 'reviews' && <button type="button" className="bookLink" onClick={() => actions.edit(book.id)}>{t('Edit book')}</button>}
      {kind === 'notes' && /^[a-f0-9-]+$/.test(entry.id) && <div className="journalActions">
        <button type="button" className="bookLink" onClick={() => actions.note(entry.id)}>{t('Edit note')}</button>
        <button type="button" className="bookLink" onClick={() => actions.removeNote(entry.id)}>{t('Delete note')}</button>
      </div>}
    </div>
    {kind === 'quotes' && <button type="button" className="journalStar" aria-label={t('Star passage')} aria-pressed={entry.marked}
      onClick={() => actions.star(book.id, entry.index)}>{entry.marked ? '★' : <Icon path={actions.symbols[16]} />}</button>}
  </article>
}

function SessionBooks({ rows, actions, matches }) {
  const { books, t, locale } = actions
  const byId = new Map(books.map(book => [book.id, book]))
  const groups = new Map()
  for (const row of rows) {
    const book = byId.get(row.book_id)
    if (!book) continue
    if (!groups.has(book.id)) groups.set(book.id, { book, rows: [], seconds: 0 })
    const group = groups.get(book.id)
    group.rows.push(row)
    group.seconds += Number(row.duration_seconds) || 0
  }
  const all = [...groups.values()]
  const visible = all.filter(group => matches([group.book.title, group.book.author]))
  const count = (number, one, many) => number + ' ' + t(number === 1 ? one : many)
  const source = value => t(value === 'auto' ? 'Automatic session' : value === 'manual' ? 'Manual session' : 'Timed session')
  if (!visible.length) return null
  return <>
    <p className="sessionTotals">{[duration(all.reduce((sum, group) => sum + group.seconds, 0)),
      count(all.reduce((sum, group) => sum + group.rows.length, 0), 'session', 'sessions'), count(all.length, 'book', 'books')].join(' · ')}</p>
    {visible.map(group => <details key={group.book.id} className="sessionBook">
      <summary><Cover book={group.book} sampleIndex={actions.sampleIndex(group.book)} />
        <span><strong translate="no">{group.book.title}</strong>
          <small>{duration(group.seconds)} · {count(group.rows.length, 'session', 'sessions')}</small></span>
        <Icon path={actions.symbols[13]} /></summary>
      <ul>{group.rows.map(row => <li key={row.id}>
        <span>{new Date(row.logged_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
        <span>{source(row.source)} · {duration(Number(row.duration_seconds) || 0)}{+row.end_page > 0 && ' · ' + t('Page ' + Number(row.end_page))}</span>
      </li>)}</ul>
      <button type="button" className="bookLink" onClick={() => actions.details(group.book.id)}>{t('Book details')}</button>
    </details>)}
  </>
}

const emptyText = {
  all: 'Your quotes, notes, reviews and reading sessions will appear here.', quotes: 'No passages to show.',
  notes: 'Write a note about a book.', reviews: 'Your book reviews will appear here.', sessions: 'No reading sessions yet.',
}

function Journal({ actions }) {
  const { t, locale, books, items, favorites, symbols, signedIn, loadPassages, loadSessions } = actions
  const [mode, setMode] = useState('all')
  const [query, setQuery] = useState(null)
  const [starred, setStarred] = useState(false)
  const [limit, setLimit] = useState(pageSize)
  const [passages, setPassages] = useState([])
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(signedIn ? 'loading' : 'signedOut')
  useEffect(() => {
    let active = true
    loadPassages().then(found => { if (active) setPassages(found) }).catch(() => {})
    return () => { active = false }
  }, [])
  useEffect(() => {
    setSessions([])
    if (!signedIn) { setLoading('signedOut'); return }
    let active = true
    setLoading('loading')
    loadSessions().then(rows => { if (active) { setSessions(rows); setLoading('ready') } })
      .catch(() => { if (active) setLoading('error') })
    return () => { active = false }
  }, [signedIn, actions.accountId, actions.activeBookId])
  const entries = journalEntries({ books, items, favorites }, passages, sessions)
  const days = useMemo(() => lastSevenDays(sessions), [sessions])
  const week = days.reduce((sum, day) => sum + day.seconds, 0)
  const wanted = actions.fold(query || '').trim()
  const matches = values => !wanted || actions.fold(values.filter(Boolean).join(' ')).includes(wanted)
  const visible = entries.filter(entry => (mode === 'all' || entry.kind === mode || mode === 'quotes' && entry.kind === 'passage' ||
    mode === 'sessions' && entry.kind === 'history') &&
    (!starred || entry.marked) && matches([entry.book.title, entry.book.author, entry.body]))
  const shown = visible.slice(0, limit)
  const groups = []
  for (const entry of shown) {
    const title = mode === 'reviews' ? '' : entry.time ? dayName(entry.time, locale) : mode === 'all' ? t('Quotes and reviews') : ''
    if (groups.at(-1)?.title !== title) groups.push({ title, entries: [] })
    groups.at(-1).entries.push(entry)
  }
  const sessionsShown = mode === 'sessions' && loading === 'ready' &&
    sessions.some(row => { const book = books.find(item => item.id === row.book_id); return book && matches([book.title, book.author]) })
  const problem = { loading: 'Loading…', error: 'Could not load reading sessions.', signedOut: 'Sign in to see reading sessions.' }[loading]
  const privacy = { quotes: signedIn ? 'Private' : 'Private · On this device', notes: 'Only on this device',
    reviews: signedIn ? 'Public reviews' : 'On this device', sessions: signedIn && 'Private · Synced' }[mode]
  function select(next) { setMode(next); setStarred(false); setLimit(pageSize) }
  return <div className="journal">
    <div className="mast"><h1>{t('Journal')}</h1>
      <button type="button" className="mastButton" aria-expanded={query !== null} aria-label={t(query === null ? 'Search journal' : 'Close search')}
        onClick={() => { setQuery(query === null ? '' : null); setLimit(pageSize) }}>
        <Icon path={query === null ? 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5L21 21' : 'M6 6L18 18M18 6L6 18'} /></button></div>
    {query !== null && <input type="search" className="mastSearch" autoFocus aria-label={t('Search journal')} placeholder={t('Search journal')}
      value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize) }} />}
    <div className="journalWeek">
      <div>
        {signedIn && <><strong>{loading === 'loading' ? '…' : duration(week)}</strong><span>{t('in the last seven days')}</span></>}
        <button type="button" onClick={actions.statistics}>{t('All statistics')}</button>
      </div>
      {week > 0 && <WeekBars days={days} actions={actions} />}
    </div>
    <div className="journalBook">
      <div className="journalTabs" role="group" aria-label={t('Journal')}>
        {journalViews.map(([value, name]) => <button key={value} type="button" aria-pressed={value === mode} onClick={() => select(value)}>{t(name)}</button>)}
      </div>
      <section className="journalPage">
        {mode !== 'reviews' && mode !== 'sessions' && <div className="journalActions">
          {mode !== 'notes' && <button type="button" className="bookLink" onClick={actions.addQuote}>{t('Add quote')}</button>}
          {mode !== 'quotes' && <button type="button" className="bookLink" onClick={() => actions.note()}>{t('New note')}</button>}
          {mode === 'quotes' && <button type="button" className="bookLink" aria-pressed={starred} onClick={() => setStarred(!starred)}>{t(starred ? 'Show all' : 'Starred only')}</button>}
        </div>}
        {privacy && <small className="journalPrivacy">{t(privacy)}</small>}
        {(mode === 'sessions' && loading !== 'ready' || mode === 'all' && loading === 'error') && <p role="status">{t(problem)}</p>}
        {mode === 'sessions' && loading === 'ready' && <SessionBooks rows={sessions} actions={actions} matches={matches} />}
        {mode === 'sessions' && groups.length > 0 && <><h2>{t('Progress history')}</h2><small>{t('Only on this device')}</small></>}
        {groups.map((group, index) => <React.Fragment key={index}>
          {group.title && (mode === 'sessions' ? <h3>{group.title}</h3> : <h2>{group.title}</h2>)}
          {group.entries.map(entry => <Entry key={entry.key} entry={entry} actions={actions} />)}
        </React.Fragment>)}
        {visible.length > limit && <button type="button" className="bookSecondary" onClick={() => setLimit(limit + pageSize)}>{t('Show more')}</button>}
        {!visible.length && !sessionsShown && (mode !== 'sessions' || loading === 'ready') && <div className="journalEmpty">
          <p role="status">{t(wanted ? 'No matching journal entries. Try another search.' : starred ? 'No starred passages yet.' : emptyText[mode])}</p>
          {wanted ? <button type="button" className="bookLink" onClick={() => setQuery('')}>{t('Clear search')}</button> :
            mode === 'reviews' && <button type="button" className="bookLink" onClick={actions.library}>{t('Browse library')}</button>}
        </div>}
      </section>
    </div>
  </div>
}

let target, root, focusedControl, activeRoute
const views = { Journal, Home, Statistics, Profile, Friends }
window.IWReactRoute = {
  detach(route) {
    if (activeRoute !== route) {
      this.unmount()
      return null
    }
    focusedControl = target?.contains(document.activeElement) ? document.activeElement : null
    target?.remove()
    return target
  },
  render(slot, route, actions, previous) {
    if (previous) slot.replaceWith(previous)
    else if (!root) {
      target = slot
      root = createRoot(slot)
    }
    activeRoute = route
    const View = views[route]
    flushSync(() => root.render(<View actions={actions} />))
    if (focusedControl?.isConnected) focusedControl.focus({ preventScroll: true })
    focusedControl = null
  },
  unmount() {
    root?.unmount()
    target = root = focusedControl = activeRoute = null
  },
}
