import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Cover } from './library.jsx'

function Icon({ path }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
}

export function DeviceCover(book) {
  return <Cover book={book} sampleIndex={-1} />
}

function ReadingBook({ book, items, signedIn, t, open, request, find, download, signIn }) {
  const [results, setResults] = useState(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState(false)
  const [downloading, setDownloading] = useState(null)
  const local = items.find(item => book.files?.some(file => file.id === item.id))
  const pages = Number(book.pages)
  const progress = Number(book.progress) || 0
  const searchStatus = searching ? `${t('Searching catalogue for')} ${book.title}…` : error ? t('Catalogue unavailable. Try again.') :
    results ? `${book.title}: ${results.length} ${t(results.length === 1 ? 'edition found' : 'editions found')}` : ''
  async function findCopy() {
    if (searching) return
    setSearching(true)
    setError(false)
    setResults(null)
    try { setResults(await find(book.title)) }
    catch { setError(true) }
    finally { setSearching(false) }
  }
  async function openEdition(item) {
    if (downloading) return
    setDownloading(item.id)
    try { await download(item) }
    finally { setDownloading(null) }
  }
  return <article className="readerReadingBook" aria-busy={searching}>
    <DeviceCover {...book} />
    <div className="readerReadingBody">
      <h3><button type="button" className="openTitle" onClick={() => local ? open(local.id) : signedIn ? findCopy() : signIn()}>
        {book.title}
      </button></h3>
      <div className="by">{book.author}</div>
      <small className="readerCopyStatus">{t(local ? 'On this device' : 'No copy on this device')}</small>
      {Number.isFinite(pages) && pages > 0 && <div className="readerBookProgress">
        <span>{t('Page')} {progress} / {pages}</span>
        <div className="meter" role="progressbar" aria-label={`${book.title} · ${t('Reading progress')}`} aria-valuemin={0}
          aria-valuemax={pages} aria-valuenow={Math.min(pages, Math.max(0, progress))}>
          <b style={{ width: Math.min(100, Math.max(0, progress / pages * 100)) + '%' }} />
        </div>
      </div>}
      <div className="readerReadingActions">
        {local ? <button type="button" className="action" onClick={() => open(local.id)}>{t(local.audio ? 'Listen' : 'Continue reading')}</button> : signedIn ?
          <button type="button" className="action" disabled={searching} onClick={findCopy}>{t(searching ? 'Searching catalogue…' : 'Find a copy')}</button> :
          <button type="button" className="action" onClick={signIn}>{t('Sign in to find or request a copy')}</button>}
        {signedIn && <button type="button" className="link" onClick={() => request(book)}>{t('Ask an admin')}</button>}
      </div>
      <p className="readerSearchStatus" role="status" aria-atomic="true">{searchStatus}</p>
      {results && <div className="readerEditionResults" aria-busy={Boolean(downloading)}>
        <small>{t('Catalogue results')}</small>
        {results.length ? results.map(item => <div className="readerEdition" key={item.id}>
          <span><strong>{item.title}</strong><span className="by">{item.author} · {item.format.toUpperCase()}</span></span>
          <button type="button" className="link" disabled={Boolean(downloading)} onClick={() => openEdition(item)}>
            {t(downloading === item.id ? 'Opening…' : item.format === 'audiobook' ? 'Listen to this edition' : 'Read this edition')}
          </button>
        </div>) : <p className="fine">{t('No matching editions yet. Ask an admin for a copy.')}</p>}
      </div>}
    </div>
  </article>
}

function Shelf({ items, reading, signedIn, status, busy, allowed, symbols, t, open, manage, details, importFile, request, find, download, signIn, library }) {
  const picker = useRef(null)
  const resume = items.find(item => item.percent > 0 && item.percent < 100)
  return <>
    <section className="readerIntro">
      <div><small>{t('Your reading space')}</small><h2>{t(resume ? 'Pick up where you left off' : 'Choose your next read')}</h2>
        <p>{t('Your current books and downloaded copies, together in one place.')}</p></div>
      {resume && <button type="button" className="action" onClick={() => open(resume.id)}>{t(resume.audio ? 'Continue listening' : 'Continue reading')}</button>}
    </section>
    <section className="dashboardPanel readerCurrent" aria-labelledby="readerCurrentTitle">
      <div className="readerSectionHeading"><div><small>{t('In progress')}</small><h2 id="readerCurrentTitle">{t('Currently reading')}</h2></div>
        <span aria-hidden="true">{reading.length}</span><span className="readerSrOnly">{reading.length} {t(reading.length === 1 ? 'book currently reading' : 'books currently reading')}</span></div>
      {reading.length ? <div className="readerReadingList">{reading.map(book => <ReadingBook key={book.id} {...{ book, items, signedIn, t, open, request, find, download, signIn }} />)}</div> :
        <div className="readerCurrentEmpty"><p>{t('Books marked Reading in your library will appear here.')}</p>
          <button type="button" className="link" onClick={library}>{t('Browse library')}</button></div>}
    </section>
    <section className="dashboardPanel readerImport" aria-labelledby="readerImportTitle">
      <div><small>{t('Add to this device')}</small><h2 id="readerImportTitle">{t('Import your own copy')}</h2></div>
      <button className="link import" type="button" disabled={busy} onClick={() => picker.current.click()}>
        <Icon path={symbols[10]} /> {t('Import a book or audiobook')}
      </button>
      <input hidden ref={picker} id="pickBook" type="file" accept={allowed.map(ext => '.' + ext).join(',')}
        onChange={event => {
          const file = event.currentTarget.files[0]
          event.currentTarget.value = ''
          if (file) void importFile(file)
        }} />
      <p className="fine">{t('EPUB, PDF, TXT, MP3, M4B, M4A, OGG or WAV · DRM-free')}</p>
      <p id="fileStatus" role="status">{t(status)}</p>
    </section>
    <div id="deviceList">
      {items.length > 0 && <section className="dashboardPanel readerDeviceShelf" aria-labelledby="readerDeviceTitle">
        <div className="readerSectionHeading"><div><small>{t('Ready to open')}</small><h2 id="readerDeviceTitle">{t('On this device')}</h2></div>
          <span aria-hidden="true">{items.length}</span><span className="readerSrOnly">{items.length} {t(items.length === 1 ? 'file on this device' : 'files on this device')}</span></div>
        {items.map(item => <article className="localBook" key={item.id}>
          <DeviceCover {...item} symbols={symbols} />
          <div>
            <h3><button type="button" className="openTitle" onClick={() => open(item.id)}>{item.title}</button></h3>
            <div className="by">{item.author || t('Personal copy')}</div>
            <small className="readerFormat">{t(item.format)}</small>
            <div className="meter" role="progressbar" aria-label={`${item.title} · ${t(item.audio ? 'Listening progress' : 'Reading progress')}`}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, item.percent || 0))}>
              <b style={{ width: Math.min(100, Math.max(0, item.percent || 0)) + '%' }} />
            </div>
            <div className="row">
              <button type="button" className="link" onClick={() => open(item.id)}>{t(item.resume)}</button>
              <button type="button" className="link detailsLink" onClick={() => details(item.id)}>
                {t(item.linked ? 'Library details' : 'Link to library')}
              </button>
            </div>
          </div>
          <button type="button" className="icon" aria-label={t('Manage ' + item.title)} onClick={() => manage(item.id)}>
            <Icon path={symbols[9]} />
          </button>
        </article>)}
      </section>}
    </div>
  </>
}

function ContentsRail({ chapters, index, book, actions, t }) {
  const selected = useRef(null)
  useEffect(() => {
    const active = selected.current
    const rail = active?.parentElement
    if (rail && (active.offsetTop < rail.scrollTop ||
      active.offsetTop + active.offsetHeight > rail.scrollTop + rail.clientHeight)) {
      rail.scrollTop = Math.max(0, active.offsetTop - 70)
    }
  }, [index])
  return <aside className="chapterRail" aria-label={t('Book contents')}>
    <small>{t('Contents')}</small><h3>{book.title}</h3>
    {chapters.map((chapter, i) => <button type="button" key={i} ref={i === index ? selected : null}
      aria-current={i === index ? 'location' : undefined} onClick={() => actions.page(i)}>
      {i + 1}. {chapter.heading}
    </button>)}
  </aside>
}

function Reader({ book, view, actions }) {
  const { t, symbols } = actions
  const { audio, pdf, count, index, chapter, chapters, media, pageLabel, saveStatus, turn, percent } = view
  const last = index === count - 1
  return <>
    <div className="readHead">
      <button type="button" aria-label={t('Close reader')} onClick={actions.close}>{t('‹ Shelf')}</button>
      <span>{book.title}</span>
      <button type="button" aria-label={t('Bookmarks and passages')} onClick={actions.bookmarks}>
        <Icon path={symbols[16]} />
      </button>
    </div>
    <div id="leaf" tabIndex={0} onScroll={actions.record}>
      {audio ? <div className="listen">
        <DeviceCover {...book} audio symbols={symbols} /><h2>{book.title}</h2><p>{book.author}</p>
        <audio controls preload="metadata" aria-label={t('Audiobook playback')} src={media}
          onLoadedMetadata={actions.audioReady} onTimeUpdate={actions.record} onError={actions.audioError} />
        <div className="line">
          <button type="button" onClick={() => actions.skip(-15)}>−15 sec</button>
          <select aria-label={t('Speed')} defaultValue="1" onChange={event => actions.speed(Number(event.target.value))}>
            {[.75, 1, 1.25, 1.5, 1.75, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
          </select>
          <button type="button" onClick={() => actions.skip(15)}>+15 sec</button>
        </div>
      </div> : !count ? t('Loading…') : pdf ? <canvas key={turn} /> :
        <article className="prose" style={{ fontSize: view.fontSize, fontFamily: view.fontFamily, paddingInline: view.margin }}>
          <small>{book.title} · {index + 1}</small><h2>{chapter.heading}</h2>
          {chapter.paras.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
          <div className="endMark">❦</div>
          {last && <button type="button" className="link" onClick={actions.finish}>{t('Mark finished')}</button>}
        </article>}
    </div>
    <div id="readFoot">
      {audio ? view.audioError ? <p role="status">{t('Audio unsupported by this browser. Try a DRM-free MP3.')}</p> :
        <div className="line">{t('Listening progress')} <span id="readPercent">{percent == null ? '—' : percent + '%'}</span></div> :
        count > 0 && <>
          <div className="line">
            <button type="button" id="prev" disabled={index === 0} onClick={() => actions.turn(-1)}>{t('‹ Prev')}</button>
            <button type="button" id="chapterNo" onClick={actions.contents}>
              {pdf ? t('Page ' + (index + 1)) : '§ ' + (index + 1)} / {count}
            </button>
            <span id="readPercent" hidden={pdf}>{percent == null ? '' : percent + '%'}</span>
            <button type="button" id="next" disabled={last} onClick={() => actions.turn(1)}>{t('Next ›')}</button>
          </div>
          <div className="line controls">
            <button type="button" aria-label={t('Smaller')} onClick={() => actions.adjust(-1)}>A−</button>
            <button type="button" aria-label={t('Larger')} onClick={() => actions.adjust(1)}>A+</button>
            {pdf ? <button type="button" id="finishPdf" hidden={!last} onClick={actions.finish}>{t('Mark finished')}</button> :
              <><button type="button" onClick={actions.style}>{t('Font')}</button>
                <button type="button" onMouseDown={event => event.preventDefault()} onClick={actions.passage}>{t('Quote')}</button></>}
            <button type="button" onClick={actions.bookmark}>{t('Bookmark')}</button>
          </div>
          <div className="readerProgressMeta"><span id="readerPageEstimate">{pageLabel}</span>
            <span id="readerSaveStatus" role="status">{t(saveStatus)}</span></div>
        </>}
    </div>
    {chapters && <ContentsRail {...{ chapters, index, book, actions, t }} />}
  </>
}

let shelfRoot, shelfNode, paneRoot
window.IWReader = {
  shelf(node, props) {
    if (shelfNode !== node) {
      shelfRoot?.unmount()
      shelfNode = node
      shelfRoot = createRoot(node)
    }
    shelfRoot.render(<Shelf {...props} />)
  },
  unmountShelf() {
    shelfRoot?.unmount()
    shelfRoot = shelfNode = null
  },
  show(pane, key, props, immediate) {
    paneRoot ||= createRoot(pane)
    const update = () => paneRoot.render(<Reader key={key} {...props} />)
    if (immediate) flushSync(update)
    else update()
  },
  close() {
    paneRoot?.unmount()
    paneRoot = null
  },
}
