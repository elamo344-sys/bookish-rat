import React, { useEffect, useRef, useState } from 'react'
import { Cover, Icon, Spine } from './library.jsx'

function Meter({ value, total, label }) {
  const width = total ? Math.max(0, Math.min(100, 100 * value / total)) : 0
  return <div className="meter" role="progressbar" aria-label={label} aria-valuemin={0}
    aria-valuemax={Math.max(1, total)} aria-valuenow={Math.max(0, Math.min(total, value))}>
    <b style={{ width: width + '%' }} /></div>
}

function pageLabel(book) {
  return 'Page ' + (+book.progress || 0) + (+book.pages ? ' of ' + Number(book.pages) : '')
}

export function ShelfLabel({ title, count, onClick, t }) {
  const text = count + ' ' + t(count === 1 ? 'book' : 'books')
  return <div className="shelfLabel"><h2>{t(title)}</h2>
    {onClick ? <button type="button" onClick={onClick}>{text}</button> : count > 0 && <span>{text}</span>}
  </div>
}

// One entry per book being read: started files first, then tracked books without a started file.
function openBooks(books, resume) {
  const byId = new Map(books.map(book => [book.id, book]))
  const entries = []
  const seen = new Set()
  for (const file of resume) {
    const book = byId.get(file.bookId)
    if (book && seen.has(book.id)) continue
    if (book) seen.add(book.id)
    entries.push({ key: book?.id || file.id, book, file })
  }
  for (const book of books) {
    if (book.status === 'Reading' && !seen.has(book.id)) entries.push({ key: book.id, book })
  }
  return entries
}

function OpenBookCard({ entry, actions }) {
  const { t, symbols } = actions
  const { book, file } = entry
  const title = book?.title || file.title
  const copy = !file && book.files?.[0]
  const page = +book?.progress || 0
  const total = +book?.pages || 0
  const percent = file ? file.percent : total ? 100 * page / total : 0
  const place = file ? (file.audio ? t('Audiobook') + ' · ' + file.place : t(file.place.endsWith('%') && page ? pageLabel(book) : file.place)) :
    page || total ? t(pageLabel(book)) : book.author
  const play = file ? () => actions.openLocal(file.id) : copy ? () => actions.openLocal(copy.id) : null
  return <section className="openBook" aria-label={title}>
    <div className="openBookMain">
      <div>
        <h2 translate="no">{title}</h2>
        <p>{place}</p>
        {(file || total > 0) && <Meter value={percent} total={100} label={`${title} · ${t(file?.audio ? 'Listening progress' : 'Reading progress')}`} />}
      </div>
      {play ? <button type="button" className="playBook" aria-label={`${t(file ? file.resume : 'Continue reading')} · ${title}`} onClick={play}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7Z" fill="currentColor" /></svg>
      </button> : <button type="button" className="findCopy" onClick={() => actions.details(book.id)}>{t('Find a copy')}</button>}
    </div>
    <div className="openBookLinks">
      {book ? <>
        {(!file?.audio || page > 0 || total > 0) && <button type="button" onClick={() => actions.progress(book.id)}>{t('Update progress')}</button>}
        {actions.signedIn && <button type="button" onClick={() => actions.sessions(book.id)}>{t('Sessions')}</button>}
        <button type="button" onClick={() => actions.details(book.id)}>{t('Book details')}</button>
      </> : <button type="button" onClick={() => actions.fileDetails(file.id)}>{t('Link to library')}</button>}
      {file && <button type="button" className="manageFile" aria-label={t('Manage ' + title)} onClick={() => actions.manageLocal(file.id)}>
        <Icon path={symbols[9]} />
      </button>}
    </div>
  </section>
}

// A shelf that is wider than the screen: swipe it, or drag it with a mouse.
export function SlidingShelf({ className = '', chosen, children }) {
  const row = useRef(null)
  const drag = useRef(null)
  const slide = left => row.current.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  useEffect(() => {
    const book = chosen && row.current.querySelector('[aria-pressed=true]')
    if (book) slide(book.offsetLeft - (row.current.clientWidth - book.offsetWidth) / 2)
  }, [chosen])
  function move(event) {
    const start = drag.current
    if (!start) return
    if (!(event.buttons & 1)) { drag.current = null; return }
    const distance = event.clientX - start.x
    if (!start.moved && Math.abs(distance) < 6) return
    if (!start.moved) { start.moved = true; row.current.setPointerCapture(event.pointerId) }
    row.current.scrollLeft = start.left - distance
  }
  return <div ref={row} className={'shelfRow sliding ' + className} onDragStart={event => event.preventDefault()}
      onPointerDown={event => {
        drag.current = event.pointerType === 'mouse' && event.button === 0 ? { x: event.clientX, left: row.current.scrollLeft } : null
      }} onPointerMove={move}
      onClickCapture={event => {
        // Letting go after a drag must not open the book under the pointer.
        if (drag.current?.moved) { event.preventDefault(); event.stopPropagation() }
        drag.current = null
      }}>{children}</div>
}

function weekStart() {
  const day = new Date()
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - (day.getDay() + 6) % 7)
  return day
}

function YearStrip({ actions }) {
  const { books, t, goal, secondsSince, signedIn } = actions
  const [minutes, setMinutes] = useState(0)
  useEffect(() => {
    if (!signedIn) return
    let active = true
    secondsSince(weekStart()).then(seconds => { if (active) setMinutes(Math.round(seconds / 60)) }).catch(() => {})
    return () => { active = false }
  }, [signedIn, books])
  const read = books.filter(book => book.status === 'Read').length
  const time = (minutes >= 60 ? Math.floor(minutes / 60) + ' h ' : '') + minutes % 60 + ' min'
  return <div className="yearStrip">
    <button type="button" onClick={actions.statistics}>
      <span>{t(`${read} of ${goal} books finished`)}</span>
      {minutes > 0 && <span>{time} {t('this week')}</span>}
    </button>
    <Meter value={read} total={goal} label={t('Reading goal progress')} />
  </div>
}

export function Home({ actions }) {
  const { books, t, symbols, loadResume } = actions
  const [resume, setResume] = useState(null)
  const [chosen, setChosen] = useState(null)
  useEffect(() => {
    let active = true
    loadResume().then(items => { if (active) setResume(items) }).catch(() => {
      if (active) setResume([])
    })
    return () => { active = false }
  }, [loadResume])
  const entries = resume ? openBooks(books, resume) : []
  const current = entries.find(entry => entry.key === chosen) || entries[0]
  const waiting = books.filter(book => book.status === 'Want to read')
    .sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0))
  const next = waiting.slice(0, 12)
  if (resume && !books.length && !entries.length) return <section className="emptyLibrary">
    <h2>{t('Your library is empty.')}</h2><p>{t('Add a book to track what you read.')}</p>
    <div className="row">
      <button type="button" className="action" onClick={actions.addBook}>{t('Add book')}</button>
      {!actions.signedIn && <button type="button" className="link" onClick={actions.signIn}>{t('Sign in to sync your library')}</button>}
    </div>
  </section>
  return <div className="nowScreen">
    {actions.activeBookId && <button type="button" className="menu" onClick={() => actions.sessions(actions.activeBookId)}>
      <Icon path={symbols[7]} /><span>{t('Continue reading session')}</span><Icon path={symbols[13]} />
    </button>}
    <section className="bookshelf">
      <ShelfLabel title="Reading now" count={entries.length} t={t} />
      <SlidingShelf className="faces" chosen={chosen}>
        {entries.map(entry => {
          const shown = entry.book ? { ...entry.book, cover: entry.book.cover || entry.file?.cover } : entry.file
          return <button type="button" key={entry.key} className="faceOut" aria-pressed={entry === current}
            aria-label={[shown.title, shown.author].filter(Boolean).join(', ')} onClick={() => setChosen(entry.key)}>
            <Cover book={shown} sampleIndex={entry.book ? actions.sampleIndex(entry.book) : -1} />
          </button>
        })}
        {resume && !entries.length && <p>{t('Nothing open yet. Pick a book and start reading.')}</p>}
      </SlidingShelf>
      <div className="plank" />
    </section>
    {current && <OpenBookCard entry={current} actions={actions} />}
    <section className="bookshelf">
      <ShelfLabel title="Up next" count={waiting.length} onClick={() => actions.openStatus('Want to read')} t={t} />
      <SlidingShelf>
        {next.map((book, index) => <Spine key={book.id} book={book} actions={actions}
          leaning={index > 1 && index === next.length - 1 && next.length < 8} />)}
        {!next.length && <p>{t('Books marked Want to read will appear here.')}</p>}
      </SlidingShelf>
      <div className="plank" />
    </section>
    {books.length > 0 && <YearStrip actions={actions} />}
  </div>
}

export function Statistics({ actions }) {
  const { books, statuses, t, symbols } = actions
  const counts = new Map(statuses.map(status => [status, 0]))
  let pages = 0, ratingTotal = 0, ratingCount = 0
  for (const book of books) {
    counts.set(book.status, (counts.get(book.status) || 0) + 1)
    pages += Number(book.progress) || 0
    if (+book.rating > 0) {
      ratingTotal += Number(book.rating)
      ratingCount++
    }
  }
  const read = counts.get('Read')
  const goal = actions.goal
  const numbers = new Intl.NumberFormat(actions.locale)
  const average = new Intl.NumberFormat(actions.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const figures = [
    ['Books owned', numbers.format(books.length)], ['Books finished', numbers.format(read)],
    ['Pages logged', numbers.format(pages)], ['Average rating', ratingCount ? average.format(ratingTotal / ratingCount) : '—'],
  ]
  return <>
    <section className="dashboardPanel statsGoal">
      <div className="line"><h2>{t('Reading goal')}</h2><button type="button" className="link" onClick={actions.editGoal}>{t('Edit goal')}</button></div>
      <p>{t(`${read} of ${goal} books finished`)}</p><Meter value={read} total={goal} label={t('Reading goal progress')} />
      <div className="figures">
        {figures.map(([label, value]) => <div key={label}><b>{value}</b><span className="fine">{t(label)}</span></div>)}
      </div>
    </section>
    <section className="dashboardPanel statsStatus">
      <h2>{t('By status')}</h2>
      {statuses.map(status => <React.Fragment key={status}>
        <button type="button" className="line" style={{ width: '100%' }} onClick={() => actions.openStatus(status)}>
          {t(status)}<span>{numbers.format(counts.get(status))} <Icon path={symbols[13]} /></span>
        </button>
        <Meter value={counts.get(status)} total={books.length} label={`${t(status)} · ${t('Share of library')}`} />
      </React.Fragment>)}
    </section>
  </>
}
