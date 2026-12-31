import React, { useEffect, useState } from 'react'
import { Cover, Icon } from './library.jsx'
import { DeviceCover } from './reader.jsx'

function Meter({ value, total, label }) {
  const width = total ? Math.max(0, Math.min(100, 100 * value / total)) : 0
  return <div className="meter" role="progressbar" aria-label={label} aria-valuemin={0}
    aria-valuemax={Math.max(1, total)} aria-valuenow={Math.max(0, Math.min(total, value))}>
    <b style={{ width: width + '%' }} /></div>
}

function pageLabel(book) {
  return 'Page ' + (+book.progress || 0) + (+book.pages ? ' of ' + Number(book.pages) : '')
}

function BookLinks({ book, actions, showProgress = true }) {
  return <>
    {showProgress && <button type="button" className="link" onClick={() => actions.progress(book.id)}>
      {actions.t('Update progress')}
    </button>}
    {actions.signedIn && <button type="button" className="link" onClick={() => actions.sessions(book.id)}>
      {actions.t('Reading sessions')}
    </button>}
  </>
}

function TrackingCard({ book, actions }) {
  const page = +book.progress || 0
  const total = +book.pages || 0
  return <article className="reading trackingCard" data-reading-book={book.id}>
    <Cover book={book} sampleIndex={actions.sampleIndex(book)} />
    <div>
      <h3><button type="button" className="display" onClick={() => actions.details(book.id)}>{book.title}</button></h3>
      <div className="by">{book.author}</div>
      <div className="line nums"><span>{actions.t(pageLabel(book))}</span><span>{total ? Math.round(100 * page / total) + '%' : ''}</span></div>
      {total > 0 && <Meter value={page} total={total} label={`${book.title} · ${actions.t('Reading progress')}`} />}
      <div className="readingProgressActions">
        <button type="button" className="action" onClick={actions.reader}>{actions.t(book.files?.length ? 'Open Reader' : 'Find a copy in Reader')}</button>
        <BookLinks book={book} actions={actions} />
      </div>
    </div>
  </article>
}

function ResumeCard({ file, book, actions }) {
  const { t, symbols } = actions
  const title = book?.title || file.title
  const author = book?.author || file.author
  const hasPage = book && Boolean(+book.pages || +book.progress)
  const open = () => actions.openLocal(file.id)
  return <section className="dashboardPanel resumePanel">
    <div className="line">
      <h2>{t(file.audio ? 'Continue listening' : 'Continue reading')}</h2>
      <button type="button" className="link" onClick={actions.reader}>{t('Open Reader')}<Icon path={symbols[13]} /></button>
    </div>
    <article className="localBook">
      <DeviceCover {...file} title={book?.title || file.title} author={book?.author || file.author} cover={book?.cover || file.cover} />
      <div>
        <h3><button type="button" className="openTitle" onClick={open}>{title}</button></h3>
        <div className="by">{author || t('Personal copy')}</div>
        {file.audio && <small className="readerFormat">{t('Audiobook')}</small>}
        <Meter value={file.percent} total={100} label={`${title} · ${t(file.audio ? 'Listening progress' : 'Reading progress')}`} />
        {hasPage && <div className="nums">{t(pageLabel(book))}</div>}
        <button type="button" className="action" onClick={open}>{t(file.resume)}</button>
        <div className="row resumeLinks">
          <button type="button" className="link detailsLink" onClick={() => actions.fileDetails(file.id)}>
            {t(book ? 'Library details' : 'Link to library')}
          </button>
          {book && <BookLinks book={book} actions={actions} showProgress={!file.audio || hasPage} />}
        </div>
      </div>
      <button type="button" className="icon" aria-label={t('Manage ' + title)} onClick={() => actions.manageLocal(file.id)}>
        <Icon path={symbols[9]} />
      </button>
    </article>
  </section>
}

export function Home({ actions }) {
  const { books, t, symbols, loadResume } = actions
  const [resume, setResume] = useState([])
  useEffect(() => {
    let active = true
    loadResume().then(items => { if (active) setResume(items) }).catch(() => {
      if (active) setResume([])
    })
    return () => { active = false }
  }, [loadResume])
  const byId = new Map(books.map(book => [book.id, book]))
  const resumedIds = new Set(resume.map(file => file.bookId))
  const reading = books.filter(book => book.status === 'Reading' && !resumedIds.has(book.id))
  const next = books.filter(book => book.status === 'Want to read')
    .sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0)).slice(0, 3)
  const quote = books.find(book => book.quotes)
  return <>
    {actions.activeBookId && <button type="button" className="menu" onClick={() => actions.sessions(actions.activeBookId)}>
      <Icon path={symbols[7]} /><span>{t('Continue reading session')}</span><Icon path={symbols[13]} />
    </button>}
    <div id="homeResume">{resume.map(file => <ResumeCard key={file.id} file={file} book={byId.get(file.bookId)} actions={actions} />)}</div>
    {!books.length ? <section className="emptyLibrary">
      <h2>{t('Your library is empty.')}</h2><p>{t('Add a book to track what you read.')}</p>
      <div className="row">
        <button type="button" className="action" onClick={actions.addBook}>{t('Add book')}</button>
        {!actions.signedIn && <button type="button" className="link" onClick={actions.signIn}>{t('Sign in to sync your library')}</button>}
      </div>
    </section> : <div className="readingDashboard">
      {reading.length > 0 && <section id="homeTracking" className="dashboardPanel">
        <h2>{t('In progress')}</h2>
        {reading.map(book => <TrackingCard key={book.id} book={book} actions={actions} />)}
      </section>}
      <section className="dashboardPanel nextPanel">
        <div className="line"><h2>{t('Up next')}</h2>
          <button type="button" className="link" onClick={actions.library}>{t('View library')}<Icon path={symbols[13]} /></button>
        </div>
        {next.length ? <div className="grid">{next.map(book => <button key={book.id} type="button" className="tile" onClick={() => actions.details(book.id)}>
          <Cover book={book} sampleIndex={actions.sampleIndex(book)} /><strong>{book.title}</strong><em>{book.author}</em>
          {book.files?.length > 0 && <small className="deviceLabel">{book.files.map(file => file.kind).join(' · ')} · {t('On device')}</small>}
        </button>)}</div> : <p>{t('Books marked Want to read will appear here.')}</p>}
      </section>
      {quote && <section className="quote">
        <h2>{t('Saved quote')}</h2><blockquote>“{quote.quotes.split('\n')[0]}”</blockquote>
        <button type="button" className="link" onClick={actions.quotes}>{quote.title} · {quote.author}</button>
      </section>}
    </div>}
  </>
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
