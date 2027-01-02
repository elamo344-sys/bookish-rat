import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Cover, Icon } from './library.jsx'

const uploadIcon = 'M12 16V4M7 9L12 4L17 9M4 15V20H20V15'
const askIcon = 'M4 4H20V16H12L7 20V16H4Z'
const penIcon = 'M4 20L5 15L16 4L20 8L9 19Z'

function OtherWay({ icon, title, hint, ...button }) {
  return <button type="button" className="otherWay" {...button}>
    <span className="otherWayIcon"><Icon path={icon} /></span>
    <span><strong>{title}</strong><small>{hint}</small></span>
  </button>
}

function ReadyRow({ item, actions, busy, preview, openEdition }) {
  const { translate: t } = actions
  const own = actions.books.find(book => book.editionId === item.id || book.files?.some(file => file.id === item.id))
  const onDevice = own?.files?.some(file => file.id === item.id)
  const label = onDevice ? (item.format === 'audiobook' ? 'Listen' : 'Read') : own ? 'Download again' : 'Get'
  return <article className="addRow">
    <Cover book={{ ...item, cover: item.cover_url }} sampleIndex={-1} />
    <div>
      <strong translate="no">{item.title}</strong>
      <span translate="no">{item.author}</span>
      <span>{actions.editionLabel(item)}</span>
      {item.format === 'epub' && !preview && <button type="button" className="bookLink" disabled={Boolean(busy)}
        onClick={() => openEdition(item, true)}>{t(busy === item.id + ':preview' ? 'Opening…' : 'Preview', true)}</button>}
    </div>
    <button type="button" className="addRowMain" aria-label={`${t(label, true)}: ${item.title}`} disabled={Boolean(busy)} onClick={() => openEdition(item, false)}>
      {t(busy === item.id ? 'Opening…' : label, true)}</button>
    {preview && <p translate="no">{preview}</p>}
  </article>
}

function TrackRow({ row, actions, hide }) {
  const { translate: t } = actions
  const { book, metadata, isbn, year, work, version, source } = row
  const own = actions.books.find(item => {
    if (item.appleEdition) return item.appleEdition === book.appleEdition
    if (item.isbn && isbn) return String(item.isbn).replace(/[-\s]/g, '') === isbn.replace(/[-\s]/g, '')
    return actions.sameBook(item, book)
  })
  return <article className="addRow">
    <img className="cover" alt="" src={book.cover} referrerPolicy="no-referrer" onError={hide} />
    <div>
      <strong translate="no">{book.title}</strong>
      <span translate="no">{book.author}</span>
      <span><span translate="no">{[book.genre || metadata?.genre, year].filter(Boolean).join(' · ')}</span> · {t(version)}</span>
    </div>
    <button type="button" className="addRowMain quiet" aria-label={`${t(own ? 'Open' : 'Add')}: ${book.title}`}
      onClick={() => own ? actions.details(own.id) : actions.addApple(book, work, isbn)}>{t(own ? 'Open' : 'Add')}</button>
    <div className="addRowLinks">
      <a className="bookLink" href={source} target="_blank" rel="noopener noreferrer">{t('View on Apple Books')}</a>
      {actions.signedIn && <button type="button" className="bookLink" onClick={() => actions.request(book)}>{t('Ask an admin')}</button>}
    </div>
  </article>
}

function AddBook({ actions, title, close }) {
  const { translate: t, signedIn } = actions
  const field = useRef(null)
  const picker = useRef(null)
  const search = useRef(null)
  const mounted = useRef(false)
  const [term, setTerm] = useState(title)
  const [apple, setApple] = useState({ state: 'idle', rows: [] })
  const [catalogue, setCatalogue] = useState({ state: 'idle', rows: [] })
  const [busy, setBusy] = useState('')
  const [importing, setImporting] = useState(false)
  const [previews, setPreviews] = useState({})
  useEffect(() => {
    mounted.current = true
    if (title) find(title)
    else field.current.focus({ preventScroll: true })
    return () => { mounted.current = false; search.current?.abort() }
  }, [])

  function submit(event) {
    event.preventDefault()
    const value = term.trim()
    if (!value) return
    field.current.blur()
    find(value)
  }

  function find(value) {
    search.current?.abort()
    const request = new AbortController()
    search.current = request
    const current = () => mounted.current && search.current === request
    setPreviews({})
    setApple({ state: 'loading', rows: [] })
    setCatalogue({ state: signedIn ? 'loading' : 'idle', rows: [] })
    if (signedIn) actions.catalogue(value).then(rows => {
      if (current()) setCatalogue({ state: 'ready', rows })
    }).catch(() => { if (current()) setCatalogue({ state: 'error', rows: [] }) })
    actions.apple(value, request.signal).then(rows => {
      if (!current()) return
      setApple({ state: 'ready', rows })
      rows.forEach(row => row.work.then(work => {
        if (!current() || !work) return
        setApple(previous => ({ ...previous, rows: previous.rows.map(item =>
          item.key === row.key ? { ...item, metadata: actions.openLibraryDetails(work) } : item) }))
      }))
    }).catch(() => { if (current()) setApple({ state: 'error', rows: [] }) })
  }

  async function openEdition(item, preview) {
    const request = search.current
    const current = () => mounted.current && search.current === request
    setBusy(item.id + (preview ? ':preview' : ''))
    try {
      const text = await actions.getEdition(item, { preview, current })
      if (text && current()) setPreviews(previous => ({ ...previous, [item.id]: text }))
    } finally {
      if (mounted.current) setBusy('')
    }
  }

  async function importFile(event) {
    const file = event.currentTarget.files[0]
    event.currentTarget.value = ''
    if (!file) return
    setImporting(true)
    try { await actions.importFile(file) } finally { if (mounted.current) setImporting(false) }
  }

  const searching = apple.state === 'loading' || catalogue.state === 'loading'
  const nothing = apple.state === 'ready' && !apple.rows.length && !catalogue.rows.length && catalogue.state !== 'loading' && catalogue.state !== 'error'
  const typed = term.trim()
  return <>
    <div className="addHead"><h2>{t('Add to your shelves')}</h2>
      <button type="button" aria-label={t('Close')} onClick={close}><Icon path={actions.symbols[12]} /></button></div>
    <form className="addSearch" role="search" onSubmit={submit}>
      <input ref={field} type="search" value={term} onChange={event => setTerm(event.target.value)} required
        aria-label={t('Title, author or ISBN')} placeholder={t('Title, author or ISBN')} enterKeyHint="search" />
      <button aria-label={t('Search')}><Icon path={actions.symbols[2]} /></button>
    </form>
    <p role="status" className="addStatus">{searching ? t('Searching…') : nothing ? t('No matches found. Try the author’s name or ISBN.') : ''}</p>
    {(catalogue.rows.length > 0 || catalogue.state === 'error') && <section>
      <h3>{t('Ready to read or listen')}</h3>
      {catalogue.state === 'error' && <p>{t('Catalogue unavailable. Try again.', true)}</p>}
      {catalogue.rows.map(item => <ReadyRow key={item.id} {...{ item, actions, busy, openEdition }} preview={previews[item.id]} />)}
    </section>}
    {(apple.rows.length > 0 || apple.state === 'error') && <section>
      <h3>{t('Track only, no file yet')}</h3>
      {apple.state === 'error' && <p>{t('Apple Books is unavailable. Try again or add the book by hand.')}</p>}
      {apple.rows.map(row => <TrackRow key={row.key} row={row} actions={actions}
        hide={() => setApple(previous => ({ ...previous, rows: previous.rows.filter(item => item.key !== row.key) }))} />)}
    </section>}
    <section>
      <h3>{t(apple.state === 'idle' ? 'Other ways to add' : 'Not there?')}</h3>
      <OtherWay icon={uploadIcon} title={t(importing ? 'Opening file…' : 'Import from this device')} hint={t('EPUB, PDF, TXT, MP3, M4B, M4A, OGG or WAV · DRM-free')}
        disabled={importing} onClick={() => picker.current.click()} />
      <input hidden ref={picker} type="file" accept={actions.importTypes()} onChange={importFile} />
      {signedIn ? <OtherWay icon={askIcon} title={t('Ask an admin for it')} hint={t('Request an ebook or audiobook')} onClick={() => actions.request(typed ? { title: typed, author: '' } : undefined)} /> :
        <OtherWay icon={actions.symbols[8]} title={t('Sign in')} hint={t('Get ebooks and audiobooks from the catalogue')} onClick={actions.signIn} />}
      <OtherWay icon={penIcon} title={t('Type it in')} hint={t('Only the title is needed')} onClick={() => actions.manual(typed)} />
    </section>
  </>
}

let sheet
let root
let opened = 0
let currentTitle = ''
function draw(actions) {
  flushSync(() => root.render(<AddBook key={opened + ':' + (actions.accountId ?? 'guest')} actions={actions} title={currentTitle} close={() => sheet.close()} />))
}
window.IWAddBook = {
  get isOpen() { return Boolean(root) },
  open(node, actions, title = '') {
    sheet = node
    currentTitle = title
    opened++
    root ||= createRoot(sheet.querySelector('[data-react-route]'))
    sheet.setAttribute('aria-label', actions.translate('Add to your shelves'))
    if (!sheet.open) sheet.showModal()
    draw(actions)
    sheet.scrollTop = 0
  },
  update(actions) { if (root) draw(actions) },
  closed() {
    const closing = root
    root = null
    closing?.unmount()
  },
}
