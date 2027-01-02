import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Cover, Icon } from './library.jsx'

const backArrow = 'M15 5L8 12L15 19'

export function duration(seconds) {
  if (seconds > 0 && seconds < 60) return Math.ceil(seconds) + ' s'
  const minutes = Math.round(seconds / 60)
  return (minutes >= 60 ? Math.floor(minutes / 60) + ' h ' : '') + minutes % 60 + ' min'
}

export function lastSevenDays(rows) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Array.from({ length: 7 }, (_, index) => {
    const from = new Date(today)
    from.setDate(from.getDate() - 6 + index)
    const to = new Date(from)
    to.setDate(to.getDate() + 1)
    const seconds = rows.reduce((sum, row) => {
      const date = new Date(row.logged_at)
      return date >= from && date < to ? sum + (Number(row.duration_seconds) || 0) : sum
    }, 0)
    return { from, seconds }
  })
}

export function WeekBars({ days, actions }) {
  const { t, locale } = actions
  const most = Math.max(...days.map(day => day.seconds), 1)
  return <ol className="weekBars" aria-label={t('Last seven days')}>{days.map(({ from, seconds }) => <li key={+from}>
    <b aria-hidden="true" className={seconds ? '' : 'none'} style={{ height: seconds ? Math.max(6, Math.round(38 * seconds / most)) : 4 }} />
    <span aria-hidden="true">{from.toLocaleDateString(locale, { weekday: 'narrow' })}</span>
    <span className="srOnly">{from.toLocaleDateString(locale, { weekday: 'long' })}: {duration(seconds)}</span>
  </li>)}</ol>
}

// Finds a catalogue copy here, so the reader never has to search again somewhere else.
function FindCopy({ book, actions }) {
  const { t, signedIn, findCopies, downloadCopy, requestCopy } = actions
  const [state, setState] = useState('idle')
  const [results, setResults] = useState([])
  const [opening, setOpening] = useState(null)
  async function search() {
    setState('searching')
    try { setResults(await findCopies(book.title)); setState('done') }
    catch { setState('error') }
  }
  async function open(item) {
    if (opening) return
    setOpening(item.id)
    try { await downloadCopy(item) } finally { setOpening(null) }
  }
  if (!signedIn) return <button type="button" className="bookPrimary" onClick={actions.signIn}>{t('Sign in to find or request a copy')}</button>
  return <div className="findCopyPanel">
    {state !== 'done' && <button type="button" className="bookPrimary" disabled={state === 'searching'} onClick={search}>
      {t(state === 'searching' ? 'Searching catalogue…' : 'Find a copy')}
    </button>}
    <p role="status">{state === 'error' ? t('Catalogue unavailable. Try again.') :
      state === 'done' && !results.length ? t('No matching editions yet. Ask an admin for a copy.') : ''}</p>
    {results.map(item => <div className="foundCopy" key={item.id}>
      <span><strong translate="no">{item.title}</strong><small>{item.author} · {item.format.toUpperCase()}</small></span>
      <button type="button" className="bookSecondary" disabled={Boolean(opening)} onClick={() => open(item)}>
        {t(opening === item.id ? 'Opening…' : item.format === 'audiobook' ? 'Listen' : 'Read book')}
      </button>
    </div>)}
    {state === 'done' && <button type="button" className="bookSecondary" onClick={() => requestCopy(book)}>{t('Ask an admin')}</button>}
  </div>
}

function CopyButtons({ book, actions }) {
  const { t, copies, openLocal } = actions
  if (!copies.length) return <FindCopy book={book} actions={actions} />
  const [main, ...others] = [...copies].sort((a, b) => b.time - a.time)
  const finished = main.percent === 100
  const label = main.started && !finished ? t((main.audio ? 'Resume listening' : 'Resume') + (main.place === '0%' ? '' : ' · ' + main.place)) :
    t(main.audio ? 'Listen' : 'Read book')
  return <>
    <button type="button" className="bookPrimary" onClick={() => openLocal(main.id)}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7Z" fill="currentColor" /></svg>{label}
    </button>
    {others.length > 0 && <div className="bookButtons">{others.map(copy => <button type="button" className="bookSecondary" key={copy.id} onClick={() => openLocal(copy.id)}>
      {t((copy.audio ? 'Listen ' : 'Read ') + copy.kind.toUpperCase())}{copy.started ? ' · ' + copy.percent + '%' : ''}
    </button>)}</div>}
  </>
}

function ReadingTime({ book, actions }) {
  const { t, loadBookSessions } = actions
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let active = true
    loadBookSessions(book.id).then(items => { if (active) setRows(items) }).catch(() => { if (active) setRows(current => current || []) })
    return () => { active = false }
  }, [loadBookSessions, book.id])
  const total = (rows || []).reduce((sum, row) => sum + (Number(row.duration_seconds) || 0), 0)
  return <section className="bookSection">
    <div className="bookTime">
      <div><h2>{t('Time together')}</h2>
        <p>{!rows ? t('Loading…') : rows.length ? `${duration(total)}, ${rows.length} ${t(rows.length === 1 ? 'session' : 'sessions')}` : t('No reading sessions yet.')}</p></div>
      {total > 0 && <WeekBars days={lastSevenDays(rows)} actions={actions} />}
    </div>
    <button type="button" className="bookLink" onClick={() => actions.sessions(book.id)}>{t('Timer and sessions')}</button>
  </section>
}

function BookPage({ book, actions }) {
  const { t, symbols, favorites, notes, statuses, locale } = actions
  const [allQuotes, setAllQuotes] = useState(false)
  const pages = Number(book.pages) || 0
  const progress = Number(book.progress) || 0
  const listening = actions.copies.length > 0 && actions.copies.every(copy => copy.audio)
  const filePercent = Math.max(0, ...actions.copies.map(copy => copy.percent))
  const percent = pages ? Math.min(100, Math.round(100 * progress / pages)) : filePercent
  const quotes = (book.quotes || '').split('\n').map((body, index) => ({ body, index })).filter(quote => quote.body.trim())
  const shown = allQuotes ? quotes : quotes.slice(0, 3)
  return <article className="bookPage">
    <div className="bookBar">
      <button type="button" aria-label={t('Back')} onClick={actions.closeBook}><Icon path={backArrow} /></button>
      <button type="button" aria-label={t('Book options')} onClick={() => actions.bookMenu(book.id)}><Icon path={symbols[9]} /></button>
    </div>
    <header className="bookHero">
      <div className="bookHeroCover"><Cover book={book} sampleIndex={actions.sampleIndex(book)} /></div>
      <div className="bookHeroText">
        <h1 tabIndex={-1} translate="no">{book.title}</h1>
        {book.author && <p translate="no">{book.author}</p>}
        <p className="bookMeta" translate="no">
          {book.genre && <span>{book.genre}</span>}
          {book.series && <span>{book.series}{book.number ? ' · ' + book.number : ''}</span>}
          {book.shelf && <span>{t('Shelf:')} {book.shelf}</span>}
          {+book.rating > 0 && <span aria-label={`${t('Rating')}: ${book.rating} / 5`}>★ {Number(book.rating).toLocaleString(locale)}</span>}
        </p>
      </div>
    </header>
    <div className="plank" />
    <div className="bookBody">
      <CopyButtons book={book} actions={actions} />
      <section className="bookSection bookProgress">
        <label>{t('Status')}<select value={book.status || ''} onChange={event => actions.setStatus(book.id, event.target.value)}>
          {!statuses.includes(book.status) && <option value="">—</option>}
          {statuses.map(status => <option value={status} key={status}>{t(status)}</option>)}
        </select></label>
        <div className="bookPages">
          <strong>{pages || progress ? t('Page ' + progress + (pages ? ' of ' + pages : '')) : percent ? percent + '%' : t('No progress yet')}</strong>
          {(pages > 0 || !listening) && <button type="button" className="bookLink" onClick={() => actions.progress(book.id)}>{t('Update progress')}</button>}
        </div>
        {(pages > 0 || percent > 0) && <div className="meter" role="progressbar" aria-label={t(listening ? 'Listening progress' : 'Reading progress')}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><b style={{ width: percent + '%' }} /></div>}
      </section>
      {actions.signedIn && <ReadingTime book={book} actions={actions} />}
      <section className="bookSection">
        <div className="bookHead"><h2>{t('Quotes')}</h2><button type="button" className="bookLink" onClick={() => actions.addQuote(book.id)}>{t('Add a quote')}</button></div>
        {shown.map(({ body, index }) => {
          const marked = favorites.includes(book.id + ':' + index)
          return <div className="bookQuote" key={index}>
            <blockquote translate="no">{body}</blockquote>
            <button type="button" aria-label={t('Star passage')} aria-pressed={marked} onClick={() => actions.star(book.id, index)}>
              {marked ? '★' : <Icon path={symbols[16]} />}</button>
          </div>
        })}
        {!quotes.length && <p>{t('Lines you want to keep. Only you can see them.')}</p>}
        {quotes.length > 3 && <button type="button" className="bookLink" aria-expanded={allQuotes} onClick={() => setAllQuotes(!allQuotes)}>
          {t(allQuotes ? 'Show fewer' : 'Show all')} ({quotes.length})</button>}
      </section>
      <section className="bookSection">
        <div className="bookHead"><h2>{t('Notes')}</h2><button type="button" className="bookLink" onClick={() => actions.note(undefined, book.id)}>{t('New note')}</button></div>
        {notes.map(note => <div className="bookNote" key={note.id}>
          <p translate="no">{note.body}</p>
          <div><small>{new Date(note.date).toLocaleDateString(locale, { dateStyle: 'medium' })}</small>
            <button type="button" className="bookLink" onClick={() => actions.note(note.id)}>{t('Edit note')}</button>
            <button type="button" className="bookLink" onClick={() => actions.removeNote(note.id)}>{t('Delete note')}</button></div>
        </div>)}
        {!notes.length && <p>{t('Only on this device')}</p>}
      </section>
      <section className="bookSection">
        <div className="bookHead"><h2>{t('Review')}</h2><button type="button" className="bookLink" onClick={() => actions.edit(book.id)}>{t(book.review ? 'Edit' : 'Write a review')}</button></div>
        {book.review ? <p className="bookReview" translate="no">{book.review}</p> : <p>{t(actions.signedIn ? 'Reviews are public.' : 'On this device')}</p>}
      </section>
    </div>
  </article>
}

let root
window.IWBookPage = {
  render(node, book, actions) {
    root ||= createRoot(node)
    flushSync(() => root.render(<BookPage key={book.id} book={book} actions={actions} />))
  },
  close() {
    root?.unmount()
    root = null
  },
}
