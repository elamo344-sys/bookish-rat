import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { parseBlob } from 'music-metadata'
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

function audioClock(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds % 3600 / 60)
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` :
    `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

function audioClockFull(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0))
  return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function coverPalette(image) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 48
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(image, 0, 0, 48, 48)
  const pixels = context.getImageData(0, 0, 48, 48).data
  const buckets = new Map()
  for (let i = 0; i < pixels.length; i += 16) {
    if (pixels[i + 3] < 128) continue
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
    const key = `${r >> 5},${g >> 5},${b >> 5}`
    const entry = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0 }
    entry.r += r; entry.g += g; entry.b += b; entry.count++
    buckets.set(key, entry)
  }
  const colors = [...buckets.values()].map(({ r, g, b, count }) => ({
    rgb: [r / count, g / count, b / count], count,
    saturation: (Math.max(r, g, b) - Math.min(r, g, b)) / count,
    brightness: (r + g + b) / (3 * count),
  })).sort((a, b) => b.count * (1 + b.saturation / 110) - a.count * (1 + a.saturation / 110))
  const primary = colors.find(color => color.brightness > 35 && color.brightness < 230) || colors[0]
  if (!primary) return null
  const distance = (a, b) => a.rgb.reduce((sum, channel, index) => sum + Math.abs(channel - b.rgb[index]), 0)
  const secondary = colors.find(color => color !== primary && color.brightness > 55 && distance(color, primary) > 90) || primary
  const darken = color => color.rgb.map(channel => Math.round(channel * .57))
  return [darken(primary), darken(secondary)]
}

function useAudioBackdrop(book) {
  const art = useRef(null)
  useEffect(() => {
    const pane = art.current?.closest('#readerPane')
    const cover = art.current?.querySelector('iw-book-cover')
    if (!pane || !cover) return
    let active = true
    let revision = 0
    pane.classList.add('audioBackdrop')
    const update = () => {
      const image = cover.querySelector('img')
      const current = ++revision
      if (!image?.src) { pane.style.removeProperty('--audio-color-a'); pane.style.removeProperty('--audio-color-b'); return }
      const sample = new Image()
      sample.crossOrigin = 'anonymous'
      sample.src = image.src
      sample.decode().then(() => {
        if (!active || current !== revision) return
        let palette
        try { palette = coverPalette(sample) } catch { return }
        if (!palette) return
        pane.style.setProperty('--audio-color-a', palette[0].join(','))
        pane.style.setProperty('--audio-color-b', palette[1].join(','))
      }).catch(() => {})
    }
    const observer = new MutationObserver(update)
    observer.observe(cover, { childList: true, attributes: true, attributeFilter: ['src'], subtree: true })
    update()
    return () => {
      active = false
      observer.disconnect()
      pane.classList.remove('audioBackdrop')
      pane.style.removeProperty('--audio-color-a')
      pane.style.removeProperty('--audio-color-b')
    }
  }, [book.cover, book.title])
  return art
}

function AudioPlayer({ book, view, actions, t, symbols }) {
  const [panel, setPanel] = useState('')
  const [rate, setRate] = useState(() => Number(localStorage.getItem('iw-audio-rate')) || 1)
  const [deadline, setDeadline] = useState(null)
  const [remaining, setRemaining] = useState(0)
  const duration = Number.isFinite(view.duration) ? view.duration : 0
  const position = Math.max(0, view.currentTime || 0)
  const chapters = view.audioChapters || []
  const currentChapter = chapters.findLastIndex(chapter => chapter.start <= position + .1)
  const art = useAudioBackdrop(book)
  useEffect(() => {
    if (!deadline) return
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setRemaining(left)
      if (!left) { actions.pauseAudio(); setDeadline(null) }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [deadline])
  function chooseRate(next) { setRate(next); actions.speed(next); setPanel('') }
  function chooseTimer(minutes) {
    setDeadline(minutes ? Date.now() + minutes * 60000 : null)
    setRemaining(minutes * 60)
    setPanel('')
  }
  return <div className="audioPlayer">
    <audio preload="metadata" aria-label={t('Audiobook playback')} src={view.media}
      onLoadedMetadata={actions.audioReady} onTimeUpdate={actions.record} onEnded={actions.record} onError={actions.audioError} />
    <div className="audioArt" ref={art}><DeviceCover {...book} audio symbols={symbols} /></div>
    <div className="audioTitle"><small>{t('Now listening')}</small><h2>{book.title}</h2><p>{book.author}</p>
      {currentChapter >= 0 && <p className="audioChapterName">{chapters[currentChapter].title}</p>}</div>
    {view.audioError ? <p role="status">{t('Audio unsupported by this browser. Try a DRM-free MP3.')}</p> : <>
      <div className="audioTimeline">
        <input type="range" min="0" max={duration || 1} step="1" value={duration ? Math.min(duration, position) : 0}
          disabled={!duration} aria-label={t('Listening position')} onChange={event => actions.seek(Number(event.target.value))}
          style={{ '--audio-progress': `${duration ? 100 * position / duration : 0}%` }} />
        <div><span>{audioClock(position)}</span><span className="audioTotal" title={t('Elapsed / total duration')}>{duration ? `${audioClockFull(position)}/${audioClockFull(duration)}` : '—/—'}</span><span>{duration ? '−' + audioClock(duration - position) : '—'}</span></div>
      </div>
      <div className="audioTransport">
        <button type="button" className="audioSkip" aria-label={t('Back 10 seconds')} onClick={() => actions.skip(-10)}><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M11 16a16 16 0 1 1-3 15M11 7v10h10"/><text x="24" y="29">10</text></svg></button>
        <button type="button" className="audioPlay" aria-label={t(view.paused ? 'Play' : 'Pause')} onClick={actions.toggleAudio}>
          {view.paused ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z" /></svg> :
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z" /></svg>}
        </button>
        <button type="button" className="audioSkip" aria-label={t('Forward 30 seconds')} onClick={() => actions.skip(30)}><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M37 16a16 16 0 1 0 3 15M37 7v10H27"/><text x="24" y="29">30</text></svg></button>
      </div>
      <div className="audioTools">
        <button type="button" aria-expanded={panel === 'speed'} onClick={() => setPanel(panel === 'speed' ? '' : 'speed')}><strong>{rate}×</strong><span>{t('Speed')}</span></button>
        <button type="button" aria-expanded={panel === 'track'} onClick={() => setPanel(panel === 'track' ? '' : 'track')}><strong>≡</strong><span>{t(chapters.length ? 'Chapters' : 'Track')}</span></button>
        <button type="button" aria-expanded={panel === 'sleep'} onClick={() => setPanel(panel === 'sleep' ? '' : 'sleep')}><strong>◷</strong><span>{deadline ? audioClock(remaining) : t('Sleep')}</span></button>
        <button type="button" onClick={actions.bookmarks}><Icon path={symbols[16]} /><span>{t('Bookmarks')}</span></button>
      </div>
      {panel && <div className="audioPanel">
        <div className="line"><strong>{t(panel === 'speed' ? 'Playback speed' : panel === 'sleep' ? 'Sleep timer' : chapters.length ? 'Chapters' : 'Track')}</strong>
          <button type="button" aria-label={t('Close')} onClick={() => setPanel('')}>×</button></div>
        {panel === 'speed' && <div className="audioOptions">{[.75, 1, 1.25, 1.5, 1.75, 2].map(value =>
          <button key={value} type="button" aria-pressed={rate === value} onClick={() => chooseRate(value)}>{value}×</button>)}</div>}
        {panel === 'sleep' && <div className="audioOptions">{[0, 5, 15, 30, 45, 60].map(minutes =>
          <button key={minutes} type="button" aria-pressed={minutes === 0 && !deadline} onClick={() => chooseTimer(minutes)}>{minutes ? `${minutes} ${t('min')}` : t('Off')}</button>)}</div>}
        {panel === 'track' && (chapters.length ? <div className="audioChapters">{chapters.map((chapter, index) => {
          const end = chapter.end > chapter.start ? chapter.end : chapters[index + 1]?.start || duration
          return <button key={`${chapter.start}-${index}`} type="button" aria-current={index === currentChapter ? 'location' : undefined}
            onClick={() => { actions.seek(chapter.start); setPanel('') }}>
            <span className="audioChapterNumber">{index + 1}</span><span className="audioChapterText"><strong>{chapter.title}</strong>
              <small>{audioClock(chapter.start)}{end > chapter.start ? ` · ${audioClock(end - chapter.start)}` : ''}</small></span>
          </button>
        })}</div> : <div className="audioTrack"><span>{t('Track 1 of 1')} · {book.title}</span>
          <button type="button" className="link" onClick={() => { actions.seek(0); setPanel('') }}>{t('Restart track')}</button></div>)}
      </div>}
    </>}
  </div>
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
      {audio ? <AudioPlayer {...{ book, view, actions, t, symbols }} /> : !count ? t('Loading…') : pdf ? <canvas key={turn} /> :
        <article className="prose" style={{ fontSize: view.fontSize, fontFamily: view.fontFamily, paddingInline: view.margin }}>
          <small>{book.title} · {index + 1}</small><h2>{chapter.heading}</h2>
          {chapter.paras.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
          <div className="endMark">❦</div>
          {last && <button type="button" className="link" onClick={actions.finish}>{t('Mark finished')}</button>}
        </article>}
    </div>
    {!audio && <div id="readFoot">
      {count > 0 && <>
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
    </div>}
    {chapters && <ContentsRail {...{ chapters, index, book, actions, t }} />}
  </>
}

let shelfRoot, shelfNode, paneRoot
window.IWReader = {
 async audioChapters(file) {
  const metadata = await parseBlob(file, { includeChapters: true, skipCovers: true, skipPostHeaders: true, maxChapterCount: 1000 })
  const rows = (metadata.common.chapters || []).map((chapter, index) => {
   const scale = Number(chapter.timeScale) || 1
   return { title: String(chapter.title || '').trim() || `Chapter ${index + 1}`,
    start: Number(chapter.start) / scale, end: chapter.end == null ? null : Number(chapter.end) / scale }
  }).filter(chapter => Number.isFinite(chapter.start) && chapter.start >= 0)
  rows.sort((a, b) => a.start - b.start)
  return rows.filter((chapter, index) => !index || chapter.start > rows[index - 1].start)
 },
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
