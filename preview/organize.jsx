import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Cover, Icon } from './library.jsx'
import { Home, Statistics } from './dashboard.jsx'
import { Friends, Profile } from './account.jsx'

const shelfViews = [['shelf', 'My shelves'], ['genre', 'By genre'], ['series', 'Series']]
const journalViews = [['quotes', 'Quotes'], ['notes', 'Notes'], ['reviews', 'Reviews'], ['history', 'Progress history'], ['sessions', 'Sessions']]

function Tabs({ options, label, active, select, t }) {
  return <div className="shelfViews" role="group" aria-label={t(label)}>
    {options.map(([value, name]) => <button key={value} type="button" aria-pressed={value === active}
      onClick={() => select(value)}>{t(name)}</button>)}
  </div>
}

function MenuRow({ icon, label, onClick, actions }) {
  return <button type="button" className="menu" onClick={onClick}>
    <Icon path={actions.symbols[icon]} /><span>{actions.t(label)}</span><Icon path={actions.symbols[13]} />
  </button>
}

function ShelfBook({ book, actions, list = false }) {
  const { t } = actions
  const files = book.files?.map(file => file.kind)
  const badge = files?.length ? <small className="deviceLabel">{files.join(' · ')} · {t('On device')}</small> : null
  return <button type="button" className={list ? 'entry' : 'tile'} onClick={() => actions.details(book.id)}>
    <Cover book={book} sampleIndex={actions.sampleIndex(book)} />
    {list ? <>
      <span><span className="display" style={{ fontSize: 20 }}>{book.title}</span><br />
        <span className="fine">{[book.author, t(book.status)].filter(Boolean).join(' · ')}</span>{badge}</span>
      <Icon path={actions.symbols[13]} />
    </> : <><strong>{book.title}</strong><em>{book.author}</em>{badge}</>}
  </button>
}

function groupBooks(books, field, fold) {
  const groups = new Map()
  for (const book of books) {
    const name = field === 'series' ? book.series : book[field]?.trim()
    if (!name) continue
    const key = field === 'series' ? name : fold(name)
    if (!groups.has(key)) groups.set(key, { name, items: [] })
    groups.get(key).items.push(book)
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name))
}

function Shelves({ actions }) {
  const { books, shelfMode, t, fold } = actions
  const series = shelfMode === 'series'
  const genres = shelfMode === 'genre'
  const groups = groupBooks(books, shelfMode, fold)
  if (genres) {
    const items = books.filter(book => !book.genre?.trim())
    if (items.length) groups.push({ name: 'No genre assigned', items, uncategorized: true })
  }
  const empty = series ? 'Set the series and reading order when editing a book.' :
    genres ? 'Add a genre from a book’s details.' : 'Your custom shelves will appear here.'
  return <>
    <Tabs options={shelfViews} label="Browse books by" active={shelfMode} select={actions.selectShelf} t={t} />
    <div id="shelfView">
      {shelfMode === 'shelf' && groups.length > 0 && <MenuRow icon={10} label="Create or update a shelf" onClick={actions.editShelf} actions={actions} />}
      {groups.map(({name, items, uncategorized}) => {
        const read = series ? items.filter(book => book.status === 'Read').length : 0
        const ordered = series ? [...items].sort((a, b) => (+a.number || Infinity) - (+b.number || Infinity)) : items
        return <section className="dashboardPanel" aria-label={uncategorized ? t(name) : name} key={uncategorized ? 'uncategorized' : 'named-' + name}>
          <div className="line"><h2>{uncategorized ? t(name) : name}</h2>
            {!uncategorized && <span className="fine">{t(series ? `${read} of ${items.length} read` :
              `${items.length} ${items.length === 1 ? 'book' : 'books'}`)}</span>}
          </div>
          {series ? <>
            <div className="meter" role="progressbar" aria-label={`${name} · ${t('Series progress')}`}
              aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={read}>
              <b style={{ width: 100 * read / items.length + '%' }} />
            </div>
            {ordered.map(book => <div className="line" key={book.id}>
              <small style={{ marginRight: 16 }}>{book.number || '—'}</small><ShelfBook book={book} actions={actions} list />
            </div>)}
          </> : <div className="grid">{items.map(book => <ShelfBook book={book} key={book.id} actions={actions} />)}</div>}
        </section>
      })}
      {!groups.length && <section className="dashboardPanel shelvesEmpty"><p>{t(empty)}</p>
        <button type="button" className="link" onClick={shelfMode === 'shelf' ? actions.editShelf : actions.library}>
          {t(shelfMode === 'shelf' ? 'Create a shelf' : 'Browse library')}
        </button>
      </section>}
    </div>
  </>
}

function Quotes({ actions, readerPassages, matches, starred, query, clearQuery }) {
  const { books, favorites, t } = actions
  const quotes = books.flatMap(book => (book.quotes || '').split('\n').flatMap((body, index) => {
    const marked = favorites.includes(book.id + ':' + index)
    return body.trim() && (!starred || marked) && matches([body, book.title, book.author])
      ? [{ book, body, index, marked }] : []
  }))
  const passages = starred ? [] : readerPassages.filter(item => matches([item.label, item.title, item.author]))
  return <>
    {passages.length > 0 && <section className="linkedReader">
      {passages.map(item => <article className="quote" key={item.key}>
        <small>{t('From the reader')}</small><blockquote>{item.label}</blockquote>
        <button type="button" className="link" onClick={() => actions.openPassage(item)}>{item.title}</button>
      </article>)}
    </section>}
    <div>{quotes.map(({ book, body, index, marked }) => <article className="quote" key={book.id + ':' + index}>
      <blockquote>{body}</blockquote>
      <div className="line">
        <button type="button" className="link" onClick={() => actions.details(book.id)}>{book.title}</button>
        <button type="button" className="icon active" aria-label={t('Star passage')} aria-pressed={marked}
          onClick={() => actions.star(book.id, index)}>{marked ? '★' : <Icon path={actions.symbols[16]} />}</button>
      </div>
    </article>)}</div>
    {!quotes.length && !passages.length && <div className="journalEmpty">
      <p role="status">{t(query ? 'No matching journal entries. Try another search.' : starred ? 'No starred passages yet.' : 'No passages to show.')}</p>
      {query && <button type="button" className="link" onClick={clearQuery}>{t('Clear search')}</button>}
    </div>}
  </>
}

function JournalEntries({ actions, mode, matches, query, clearQuery }) {
  const { books, items, t } = actions
  const reviews = mode === 'reviews'
  const byId = new Map(books.map(book => [book.id, book]))
  const entries = reviews ? books.filter(book => book.review?.trim()).map(book => ({ book: book.id, body: book.review })) :
    items.filter(item => item.mode === mode)
  const visible = entries.filter(item => {
    const book = byId.get(item.book)
    return book && matches([book.title, book.author, item.body])
  })
  const empty = reviews ? 'Your book reviews will appear here.' :
    mode === 'notes' ? 'Write a note about a book.' : 'Future progress updates will appear here.'
  return visible.length ? visible.map(item => {
    const book = byId.get(item.book)
    const date = item.date ? new Date(item.date).toLocaleString(actions.locale, {
      dateStyle: 'medium', timeStyle: 'short',
    }) : ''
    return <article className="journalEntry" key={item.id || book.id}>
      <small>{date}</small>
      <button type="button" className="display" onClick={() => actions.details(book.id)}>{book.title}</button>
      {item.body ? <p>{item.body}</p> : <p>{t(item.status)}{item.progress ? ' · ' + t('Page ' + Number(item.progress)) : ''}</p>}
      {reviews && <button type="button" className="link" onClick={() => actions.edit(book.id)}>{t('Edit book')}</button>}
      {mode === 'notes' && /^[a-f0-9-]+$/.test(item.id) && <>
        <button type="button" className="link" onClick={() => actions.note(item.id)}>{t('Edit note')}</button>{' '}
        <button type="button" className="link danger" onClick={() => actions.removeNote(item.id)}>{t('Delete note')}</button>
      </>}
    </article>
  }) : <div className="journalEmpty"><p role="status">{t(query ? 'No matching journal entries. Try another search.' : empty)}</p>
    {query ? <button type="button" className="link" onClick={clearQuery}>{t('Clear search')}</button> :
      (mode === 'reviews' || mode === 'history') && <button type="button" className="link" onClick={actions.library}>{t('Browse library')}</button>}
  </div>
}

function sessionTime(seconds) {
  const duration = Math.max(0, Math.floor(Number(seconds) || 0))
  const minutes = Math.floor(duration / 60)
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${String(minutes % 60).padStart(2, '0')}m` :
    minutes ? `${minutes}m ${String(duration % 60).padStart(2, '0')}s` : `${duration}s`
}

function JournalSessions({ actions, matches, query, clearQuery }) {
  const { books, t, locale, signedIn, loadSessions } = actions
  const [rows, setRows] = useState([])
  const [state, setState] = useState('loading')
  useEffect(() => {
    if (!signedIn) { setState('signedOut'); return }
    let active = true
    setState('loading')
    loadSessions().then(items => { if (active) { setRows(items); setState('ready') } })
      .catch(() => { if (active) setState('error') })
    return () => { active = false }
  }, [signedIn, actions.accountId])
  if (state !== 'ready') return <div className="journalEmpty"><p role="status">{t({
    loading: 'Loading…', error: 'Could not load reading sessions.', signedOut: 'Sign in to see reading sessions.',
  }[state])}</p></div>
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
  const date = value => new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const source = value => t(value === 'auto' ? 'Automatic session' : value === 'manual' ? 'Manual session' : 'Timed session')
  return <>
    <div className="sessionTotals" aria-label={t('Reading session totals')}>
      <span><strong>{sessionTime(all.reduce((sum, group) => sum + group.seconds, 0))}</strong><small>{t('Total time')}</small></span>
      <span><strong>{all.reduce((sum, group) => sum + group.rows.length, 0)}</strong><small>{t('Sessions')}</small></span>
      <span><strong>{all.length}</strong><small>{t('Books')}</small></span>
    </div>
    {visible.length ? <div className="sessionBooks">{visible.map(group => <details key={group.book.id} className="sessionBook">
      <summary><span className="sessionBookTitle">{group.book.title}<small>{group.book.author}</small></span>
        <span className="sessionBookMeta">{group.rows.length} {t(group.rows.length === 1 ? 'session' : 'sessions')} · {sessionTime(group.seconds)}</span></summary>
      <div className="sessionBookHistory">
        <button type="button" className="link" onClick={() => actions.details(group.book.id)}>{t('Book details')}</button>
        <ul>{group.rows.map(row => <li key={row.id}><span>{date(row.logged_at)}</span><span>{source(row.source)} · {sessionTime(row.duration_seconds)} · {t('Page')} {row.end_page}</span></li>)}</ul>
      </div>
    </details>)}</div> : <div className="journalEmpty"><p role="status">{t(query ? 'No matching books with reading sessions.' : 'No reading sessions yet.')}</p>
      {query && <button type="button" className="link" onClick={clearQuery}>{t('Clear search')}</button>}</div>}
  </>
}

function Journal({ actions }) {
  const searchField = useRef(null)
  const [mode, setMode] = useState('quotes')
  const [query, setQuery] = useState('')
  const [starred, setStarred] = useState(false)
  const [readerPassages, setReaderPassages] = useState([])
  const { t, signedIn, loadPassages } = actions
  useEffect(() => {
    if (mode !== 'quotes') return
    let active = true
    loadPassages().then(items => { if (active) setReaderPassages(items) }).catch(() => {
      if (active) setReaderPassages([])
    })
    return () => { active = false }
  }, [loadPassages, mode])
  function select(view) {
    setMode(view)
    setQuery('')
    setStarred(false)
  }
  function clearSearch() { searchField.current?.focus(); setQuery('') }
  const matches = values => actions.fold(values.join(' ')).includes(actions.fold(query))
  const privacy = mode === 'quotes' ? (signedIn ? 'Private' : 'Private · On this device') :
    mode === 'reviews' ? (signedIn ? 'Public reviews' : 'On this device') :
      mode === 'sessions' ? 'Private · Synced' : 'Only on this device'
  return <>
    <Tabs options={journalViews} label="Journal" active={mode} select={select} t={t} />
    <section className="dashboardPanel journalContents">
      <div className="row"><input ref={searchField} type="search" aria-label={t('Search journal')} placeholder={t('Search journal')}
        value={query} onChange={event => setQuery(event.target.value)} /></div>
      <div className="line journalTools">
        {mode === 'quotes' && <>
          <button type="button" className="link" onClick={actions.addQuote}>{t('Add quote')}</button>
          <button type="button" className="link" aria-pressed={starred} onClick={() => setStarred(!starred)}>
            {t(starred ? 'Show all' : 'Starred only')}</button>
        </>}
        {mode === 'notes' && <button type="button" className="link" onClick={() => actions.note()}>{t('New note')}</button>}
      </div>
      <small>{t(privacy)}</small>
      <div id="quotes">
        {mode === 'quotes' ? <Quotes {...{ actions, readerPassages, matches, starred, query }} clearQuery={clearSearch} /> :
          mode === 'sessions' ? <JournalSessions {...{ actions, matches, query }} clearQuery={clearSearch} /> :
            <JournalEntries {...{ actions, mode, matches, query }} clearQuery={clearSearch} />}
      </div>
    </section>
    <div className="journalStatistics">
      <MenuRow icon={7} label="Reading statistics" onClick={actions.statistics} actions={actions} />
    </div>
  </>
}

let target, root, focusedControl, activeRoute
const views = { Bookshelves: Shelves, Journal, Home, Statistics, Profile, Friends }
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
