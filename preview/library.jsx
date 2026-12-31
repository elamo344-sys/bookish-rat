import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'

export function Icon({ path }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
}

export function Cover({ book, sampleIndex }) {
  if (!book.cover && book.files?.some(file => file.id === 'sample')) {
    return <span className="cover localStory" aria-hidden="true"><img alt="" src="assets/etching.png" />
      <span>Thursday,<br />If Fine</span></span>
  }
  if (!book.cover && sampleIndex >= 0) return <span className="cover print" aria-hidden="true"
    style={{ backgroundPosition: `${[.5, 50, 99.5][sampleIndex % 3]}% ${sampleIndex < 3 ? 1 : 99}%` }} />
  return <iw-book-cover class="cover coverJacket" {...bookCoverAttributes(book)} />
}

function BookCollection({ books, actions, t, filters, setFilters, view, setView }) {
  const searchField = useRef(null)
  const { query, status, sort } = filters
  const matches = books.filter(book =>
    (!status || book.status === status) &&
    actions.fold([book.title, book.author, book.genre].join(' ')).includes(actions.fold(query)))
  if (sort === 'Rating') matches.sort((a, b) => (+b.rating || 0) - (+a.rating || 0))
  else if (sort !== 'Recent') {
    const field = sort.toLowerCase()
    matches.sort((a, b) => String(a[field] || '').localeCompare(String(b[field] || '')))
  }
  const change = (key, value) => setFilters({ ...filters, [key]: value })
  const filtered = Boolean(query || status)
  const clearFilters = () => { searchField.current?.focus(); setFilters({ ...filters, query: '', status: '' }) }

  return <section className="dashboardPanel libraryCollection" aria-labelledby="libraryCollectionTitle">
    <div className="line"><h2 id="libraryCollectionTitle">{t('Your books')}</h2>
      <span className="fine">{t(`${books.length} ${books.length === 1 ? 'book' : 'books'}`)}</span></div>
    {books.length > 0 && <div className="libraryTools">
      <input ref={searchField} type="search" aria-label={t('Search your library')} placeholder={t('Search your library')}
        value={query} onChange={event => change('query', event.target.value)} />
      <div className="bar">
        <select aria-label={t('Reading status')} value={status} onChange={event => change('status', event.target.value)}>
          <option value="">{t('All books')}</option>
          {actions.statuses.map(item => <option value={item} key={item}>{t(item)}</option>)}
        </select>
        <select aria-label={t('Sort library')} value={sort} onChange={event => change('sort', event.target.value)}>
          {['Recent', 'Title', 'Author', 'Rating'].map(item => <option key={item} value={item}>{t(item)}</option>)}
        </select>
        <button type="button" className="icon" aria-label={t(view ? 'Grid view' : 'List view')}
          onClick={() => setView(!view)}><Icon path={actions.symbols[view ? 15 : 5]} /></button>
      </div>
    </div>}
    {filtered && matches.length > 0 && <div className="libraryFilterSummary">
      <span role="status" aria-atomic="true">{t('Showing')} {matches.length} {t('of')} {books.length} {t('books')}</span>
      <button type="button" className="link" onClick={clearFilters}>{t('Clear filters')}</button>
    </div>}
    <div id="results">
      {!books.length ? <section className="emptyLibrary">
        <h3>{t('Your library is empty.')}</h3><p>{t('Add a book to track what you read.')}</p>
        {!actions.signedIn && <button className="link" onClick={actions.signIn}>{t('Sign in to sync your library')}</button>}
      </section> : !matches.length ? <>
        <p>{t('No matching books.')}</p><button className="link" onClick={clearFilters}>
          {t('Clear filters')}</button>
      </> : <div className={view ? undefined : 'grid'}>
        {matches.map(book => {
          const badge = book.files?.length ? <small className="deviceLabel">
            {book.files.map(file => file.kind).join(' · ')} · {t('On device', true)}
          </small> : null
          return <button type="button" key={book.id} className={view ? 'entry' : 'tile'} onClick={() => actions.details(book.id)}>
            <Cover book={book} sampleIndex={actions.sampleIndex(book)} />
            {view ? <><span><span className="display" style={{ fontSize: 20 }}>{book.title}</span><br />
              <span className="fine">{[book.author, t(book.status)].filter(Boolean).join(' · ')}</span>{badge}</span>
              <Icon path={actions.symbols[13]} /></> :
              <><strong>{book.title}</strong><em>{book.author}</em>{badge}</>}
          </button>
        })}
      </div>}
    </div>
  </section>
}

function CatalogueResults({ catalogue, actions, t, openEdition, busy, previews }) {
  return <div id="editionResults" aria-live="polite">
    {catalogue.state === 'loading' && <p>{t('Searching catalogue…', true)}</p>}
    {catalogue.state === 'error' && <p>{t('Catalogue unavailable. Try again.', true)}</p>}
    {catalogue.rows.length > 0 && <section>
      <h2>{t('Available to download', true)}</h2>
      {catalogue.rows.map(item => {
        const own = actions.books.find(book => book.editionId === item.id || book.files?.some(file => file.id === item.id))
        const onDevice = own?.files?.some(file => file.id === item.id)
        const label = onDevice ? (item.format === 'audiobook' ? 'Listen' : 'Read') : own ? 'Download again' : 'Download & add'
        return <article key={item.id} className="catalogueEdition">
          <Cover book={{ ...item, cover: item.cover_url }} sampleIndex={-1} />
          <div>
            <strong translate="no">{item.title}</strong><div className="by" translate="no">{item.author}</div>
            <p className="fine">{actions.editionLabel(item)}</p>
            <div className="row">
              <button type="button" className="action" disabled={Boolean(busy)} onClick={() => openEdition(item, false)}>
                {t(busy === item.id ? 'Opening…' : label, true)}
              </button>
              {item.format === 'epub' && !previews[item.id] && <button type="button" className="link" disabled={Boolean(busy)}
                onClick={() => openEdition(item, true)}>{t(busy === item.id + ':preview' ? 'Opening…' : 'Preview', true)}</button>}
            </div>
            {previews[item.id] && <p translate="no">{previews[item.id]}</p>}
          </div>
        </article>
      })}
    </section>}
  </div>
}

function AddBook({ actions, t, controls }) {
  const panel = useRef(null)
  const field = useRef(null)
  const search = useRef(null)
  const mounted = useRef(false)
  const [term, setTerm] = useState('')
  const [apple, setApple] = useState({ state: 'idle', rows: [] })
  const [catalogue, setCatalogue] = useState({ state: 'idle', rows: [] })
  const [busy, setBusy] = useState('')
  const [previews, setPreviews] = useState({})
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; search.current?.abort() }
  }, [])
  controls.current = {
    open(focus, title) {
      panel.current.open = true
      if (title) {
        setTerm(title)
        find(title, false)
      }
      if (focus) {
        panel.current.scrollIntoView({ block: 'start' })
        if (title) panel.current.querySelector('summary').focus({ preventScroll: true })
        else field.current.focus({ preventScroll: true })
      }
    },
    close() { panel.current.open = false },
  }

  function submit(event) {
    event.preventDefault()
    const value = term.trim()
    if (!value) return
    field.current.blur()
    find(value)
  }

  function find(value, searchApple = true) {
    search.current?.abort()
    const request = new AbortController()
    search.current = request
    const current = () => mounted.current && search.current === request
    setPreviews({})
    setApple({ state: searchApple ? 'loading' : 'idle', rows: [] })
    setCatalogue({ state: actions.signedIn ? 'loading' : 'idle', rows: [] })
    if (actions.signedIn) {
      actions.catalogue(value).then(rows => {
        if (current()) setCatalogue({ state: 'ready', rows })
      }).catch(() => { if (current()) setCatalogue({ state: 'error', rows: [] }) })
    }
    if (searchApple) actions.apple(value, request.signal).then(rows => {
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
    setBusy(item.id + (preview ? ':preview' : ''))
    try {
      const current = () => mounted.current && search.current === request
      const text = await actions.getEdition(item, { preview, current })
      if (text && current()) setPreviews(previous => ({ ...previous, [item.id]: text }))
    } finally {
      if (mounted.current) setBusy('')
    }
  }

  return <details className="libraryAdd" ref={panel}>
    <summary><Icon path={actions.symbols[10]} /><strong>{t('Add book')}</strong></summary>
    <form className="findBook" onSubmit={submit}>
      <label htmlFor="query">{t(actions.signedIn ? 'Search Apple Books and downloads' : 'Search Apple Books')}</label>
      <input ref={field} id="query" type="search" value={term} onChange={event => setTerm(event.target.value)} required
        placeholder={t('Title, author or ISBN')} enterKeyHint="search" aria-describedby="addBookLanguages" />
      <button className="action">{t('Search')}</button>
    </form>
    <p className="fine" id="addBookLanguages">{t('English and Spanish editions')}</p>
    <div className="row">
      <button type="button" className="link manual" onClick={actions.manual}>{t('Add manually')}</button>
      {actions.signedIn && <button type="button" className="link manual" onClick={() => actions.request()}>{t('Request a book')}</button>}
    </div>
    {actions.signedIn && <CatalogueResults {...{ catalogue, actions, t, openEdition, busy, previews }} />}
    <div id="found" aria-live="polite">
      {apple.state === 'loading' && <p role="status">{t('Searching Apple Books…')}</p>}
      {apple.state === 'error' && <p>{t('Apple Books is unavailable. Try again or add the book by hand.')}</p>}
      {apple.state === 'ready' && !apple.rows.length && <p>{t('No matches found. Try the author’s name or ISBN.')}</p>}
      {apple.rows.length > 0 && <small>{t('Apple Books results')}</small>}
      {apple.rows.map(({ key, book, metadata, isbn, year, work, version, source }) => {
        const own = actions.books.find(item => {
          if (item.appleEdition) return item.appleEdition === book.appleEdition
          if (item.isbn && isbn) return String(item.isbn).replace(/[-\s]/g, '') === isbn.replace(/[-\s]/g, '')
          return actions.sameBook(item, book)
        })
        const result = <button type="button" className="entry" key={key}
          onClick={() => own ? actions.details(own.id) : actions.addApple(book, work, isbn)}>
          <img className="cover" alt="" src={book.cover} referrerPolicy="no-referrer"
            onError={() => setApple(previous => ({ ...previous, rows: previous.rows.filter(item => item.key !== key) }))} />
          <span><span className="display" style={{ fontSize: 20 }}>{book.title}</span><br />
            <span className="fine"><span translate="no">{[book.author, book.genre || metadata?.genre, year].filter(Boolean).join(' · ')}</span>
              {' · '}{t(version)}</span>
          </span><small>{t(own ? 'In library' : 'Add')}</small>
        </button>
        return <article className="bookSearchResult" key={key}>{result}
          <div className="bookSearchActions">
            <a className="link" href={source} target="_blank" rel="noopener noreferrer">{t('View on Apple Books')}</a>
            {actions.signedIn && <button type="button" className="link" onClick={() => actions.request(book)}>{t('Ask an admin')}</button>}
          </div>
        </article>
      })}
    </div>
  </details>
}

const initialFilters = { query: '', status: '', sort: 'Recent' }
const addControls = { current: null }
let collectionControls = null
let preferences = { sort: 'Recent', view: false }

function Library({ actions }) {
  const [filters, setFilters] = useState({ ...initialFilters, sort: preferences.sort })
  const [view, setList] = useState(preferences.view)
  collectionControls = {
    status(status) { setFilters(previous => ({ ...previous, status })) },
    reset() { setFilters(previous => ({ ...previous, query: '', status: '' })) },
  }
  const t = actions.translate
  return <>
    <AddBook key={actions.accountId ?? 'guest'} actions={actions} t={t} controls={addControls} />
    <BookCollection books={actions.books} actions={actions} t={t} filters={filters}
      setFilters={value => { preferences.sort = value.sort; setFilters(value) }} view={view}
      setView={value => { preferences.view = value; setList(value) }} />
  </>
}

let target
let root
let focusedControl
window.IWLibrary = {
  detach() {
    focusedControl = target?.contains(document.activeElement) ? document.activeElement : null
    target?.remove()
    return target
  },
  render(slot, actions, previous) {
    if (previous) slot.replaceWith(previous)
    else {
      target = slot
      root = createRoot(slot)
    }
    flushSync(() => root.render(<Library actions={actions} />))
    if (focusedControl?.isConnected) focusedControl.focus({ preventScroll: true })
    focusedControl = null
  },
  unmount() {
    root?.unmount()
    root = target = collectionControls = addControls.current = null
  },
  open(focus, title) { addControls.current?.open(focus, title) },
  status(value) { collectionControls?.status(value) },
  resetAfterAdd() { addControls.current?.close(); collectionControls?.reset() },
}
