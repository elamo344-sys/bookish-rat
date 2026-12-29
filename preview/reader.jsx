import React, { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'

function Icon({ path }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
}

export function DeviceCover({ cover, kind, audio, symbols }) {
  return cover ? <img className="cover" src={cover} alt="" /> :
    <span className="plate" aria-hidden="true"><Icon path={symbols[audio ? 5 : 1]} /><small>{kind}</small></span>
}

function Shelf({ items, status, busy, allowed, symbols, t, open, manage, details, importFile }) {
  const picker = useRef(null)
  return <>
    <section className="dashboardPanel readerImport">
      <button className="action import" type="button" disabled={busy} onClick={() => picker.current.click()}>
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
      {items.length > 0 && <section className="dashboardPanel">
        <h2>{t('On my shelf')}</h2>
        {items.map(item => <article className="localBook" key={item.id}>
          <DeviceCover {...item} symbols={symbols} />
          <div>
            <button type="button" className="openTitle" onClick={() => open(item.id)}>{item.title}</button>
            <div className="by">{item.author || t('Personal copy')}</div>
            <small className="readerFormat">{t(item.format)}</small>
            <div className="meter"><b style={{ width: Math.min(100, item.percent || 0) + '%' }} /></div>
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
