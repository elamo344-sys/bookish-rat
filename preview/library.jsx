import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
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

function readableInk(rgb) {
  const [r, g, b] = rgb.map(channel => {
    const value = channel / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  })
  const light = .2126 * r + .7152 * g + .0722 * b
  return 1.05 / (light + .05) > (light + .05) / .056 ? '#ffffff' : '#14110d'
}

const spineWidth = book => Math.round(Math.min(54, Math.max(34, 27 + (Number(book.pages) || 320) / 32)))

export function Spine({ book, actions, leaning }) {
  const { spineColours, jacketColours } = actions
  const button = useRef(null)
  const [colours, setColours] = useState(() => jacketColours(book.title, book.author))
  useEffect(() => {
    let active = true
    setColours(jacketColours(book.title, book.author))
    // A long shelf only looks up the covers that scroll into view.
    const seen = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      seen.disconnect()
      spineColours(book).then(rgb => {
        if (active && rgb) setColours([`rgb(${rgb})`, readableInk(rgb)])
      }).catch(() => {})
    }, { rootMargin: '200px' })
    seen.observe(button.current)
    return () => { active = false; seen.disconnect() }
  }, [book.title, book.author, book.cover, book.isbn])
  const title = book.title.split(/[:(]/)[0].trim() || book.title
  const height = Math.min(174, Math.max(114 + title.length * 7 % 23, Math.round(title.length * 9.4) + 28))
  return <button ref={button} type="button" className={'spine' + (leaning ? ' leaning' : '')} aria-label={[book.title, book.author].filter(Boolean).join(', ')}
    style={{ width: spineWidth(book), height, background: colours[0], color: colours[1] }}
    onClick={() => actions.details(book.id)}><span>{title}</span></button>
}

const arrangements = [['status', 'Status'], ['shelf', 'My shelves'], ['series', 'Series'], ['genre', 'Genre']]
const unsorted = { status: 'No status', shelf: 'Not on a shelf', series: 'Not in a series', genre: 'No genre assigned' }
const views = [['covers', 'Covers', 'M4 4H10V11H4ZM14 4H20V11H14ZM4 14H10V20H4ZM14 14H20V20H14Z'],
  ['spines', 'Spines', 'M5 4V20M10 4V20M15 4V20M20 6V20'], ['list', 'List', 'M4 6H20M4 12H20M4 18H20']]
const sorts = ['Recent', 'Title', 'Author', 'Rating']

function arrange(books, by, { fold, statuses }) {
  const order = ['Reading', ...statuses.filter(status => status !== 'Reading')]
  const groups = new Map(by === 'status' ? order.map(status => [status, { name: status, items: [] }]) : [])
  const rest = []
  for (const book of books) {
    const name = String(book[by] || '').trim()
    if (!name) { rest.push(book); continue }
    const key = by === 'status' ? name : fold(name)
    if (!groups.has(key)) groups.set(key, { name, items: [] })
    groups.get(key).items.push(book)
  }
  const named = [...groups.values()].filter(group => group.items.length)
  if (by !== 'status') named.sort((a, b) => a.name.localeCompare(b.name))
  if (by === 'series') for (const group of named) {
    group.items.sort((a, b) => (+a.number || Infinity) - (+b.number || Infinity))
    group.read = group.items.filter(book => book.status === 'Read').length
  }
  return rest.length ? [...named, { name: unsorted[by], items: rest, rest: true }] : named
}

const gap = 14
function shelfRows(items, view, width) {
  const inner = width - 48
  if (view === 'covers') {
    const columns = Math.max(3, Math.floor((inner + gap) / (132 + gap)))
    return Array.from({ length: Math.ceil(items.length / columns) }, (_, row) => items.slice(row * columns, (row + 1) * columns))
      .map(row => ({ items: row, columns }))
  }
  const rows = []
  let used = Infinity
  for (const book of items) {
    const needed = spineWidth(book) + 3
    if (used + needed > inner) { rows.push({ items: [] }); used = 0 }
    rows.at(-1).items.push(book)
    used += needed
  }
  return rows
}

function ShelfCover({ book, actions, number }) {
  const { translate: t } = actions
  const files = [...new Set(book.files?.map(file => file.kind.toUpperCase()))]
  return <button type="button" className="shelfCover" onClick={() => actions.details(book.id)}
    aria-label={[number, book.title, book.author, files.length && files.join(', ') + ' ' + t('On device', true)].filter(Boolean).join(', ')}>
    <Cover book={book} sampleIndex={actions.sampleIndex(book)} />
    {number && <small className="coverTag number">{number}</small>}
    {files.length > 0 && <small className="coverTag">{files.join(' · ')}</small>}
  </button>
}

function ListRow({ book, actions, number }) {
  const { translate: t } = actions
  return <button type="button" className="entry" onClick={() => actions.details(book.id)}>
    <Cover book={book} sampleIndex={actions.sampleIndex(book)} />
    <span><strong translate="no">{number ? number + '. ' : ''}{book.title}</strong>
      <span className="fine">{[book.author, t(book.status)].filter(Boolean).join(' · ')}</span>
      {book.files?.length > 0 && <small className="deviceLabel">{book.files.map(file => file.kind).join(' · ')} · {t('On device', true)}</small>}</span>
    <Icon path={actions.symbols[13]} />
  </button>
}

const settingsKey = 'iw-library-look'
const settings = { by: 'status', view: 'covers', sort: 'Recent' }
try {
  const saved = JSON.parse(localStorage.getItem(settingsKey)) || {}
  if (arrangements.some(([value]) => value === saved.by)) settings.by = saved.by
  if (views.some(([value]) => value === saved.view)) settings.view = saved.view
  if (sorts.includes(saved.sort)) settings.sort = saved.sort
} catch {}
function keep(change) {
  Object.assign(settings, change)
  try { localStorage.setItem(settingsKey, JSON.stringify(settings)) } catch {}
}
let controls = null

function Library({ actions }) {
  const { books, translate: t, fold } = actions
  const [query, setQuery] = useState('')
  const [{ by, view, sort }, setLook] = useState({ ...settings })
  const [width, setWidth] = useState(0)
  const field = useRef(null)
  const shelves = useRef(null)
  const choose = change => { keep(change); setLook({ ...settings }) }
  controls = { choose, clear() { setQuery('') } }
  useLayoutEffect(() => {
    const node = shelves.current
    if (!node) return
    // The page is hidden under an open book, so keep the last real width.
    const measure = () => { if (node.clientWidth) setWidth(node.clientWidth) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [books.length > 0])

  if (!books.length) return <section className="emptyLibrary">
    <h2>{t('Your library is empty.')}</h2><p>{t('Add a book to track what you read.')}</p>
    <div className="row"><button type="button" className="action" onClick={actions.addBook}>{t('Add book')}</button>
      {!actions.signedIn && <button type="button" className="link" onClick={actions.signIn}>{t('Sign in to sync your library')}</button>}
      <button type="button" className="link" onClick={actions.deviceFiles}>{t('Files on this device')}</button></div>
  </section>

  const wanted = fold(query.trim())
  const matches = books.filter(book => !wanted || fold([book.title, book.author, book.genre, book.series, book.shelf].join(' ')).includes(wanted))
  if (sort === 'Rating') matches.sort((a, b) => (+b.rating || 0) - (+a.rating || 0))
  else if (sort !== 'Recent') matches.sort((a, b) => String(a[sort.toLowerCase()] || '').localeCompare(String(b[sort.toLowerCase()] || '')))
  const groups = arrange(matches, by, actions)
  const count = number => t(`${number} ${number === 1 ? 'book' : 'books'}`)
  return <div className="libraryShelves">
    <div className="librarySearch">
      <div className="librarySearchField"><Icon path={actions.symbols[2]} />
        <input ref={field} type="search" aria-label={t('Search your library')} placeholder={t('Search')}
          value={query} onChange={event => setQuery(event.target.value)} /></div>
      <div className="segmented" role="group" aria-label={t('Show books as')}>{views.map(([value, label, icon]) =>
        <button type="button" key={value} aria-label={t(label)} aria-pressed={view === value} onClick={() => choose({ view: value })}><Icon path={icon} /></button>)}</div>
    </div>
    <div className="segmented words" role="group" aria-label={t('Arrange shelves by')}>{arrangements.map(([value, label]) =>
      <button type="button" key={value} aria-pressed={by === value} onClick={() => choose({ by: value })}>{t(label)}</button>)}</div>
    <div className="libraryCount">
      <span role="status">{wanted ? `${matches.length} ${t('of')} ${count(books.length)}` : count(books.length)}</span>
      <select aria-label={t('Sort library')} value={sort} onChange={event => choose({ sort: event.target.value })}>
        {sorts.map(item => <option key={item} value={item}>{t(item)}</option>)}</select>
    </div>
    <div ref={shelves} className="libraryRows" data-look={view}>
      {groups.map(({ name, items, rest, read }) => {
        const title = rest || by === 'status' ? t(name) : name
        return <section className="bookshelf" key={rest ? 'rest' : 'group-' + name} data-group={name} aria-label={title}>
          <div className="shelfLabel"><h2 translate={rest || by === 'status' ? undefined : 'no'}>{title}</h2>
            <span>{read === undefined ? count(items.length) : t(`${read} of ${items.length} read`)}</span></div>
          {view === 'list' ? <div className="shelfList">{items.map(book => <ListRow key={book.id} book={book} actions={actions} number={by === 'series' && book.number} />)}</div> :
            width > 0 && shelfRows(items, view, width).map(row => <React.Fragment key={row.items[0].id}>
              {view === 'spines' ? <div className="shelfRow">{row.items.map(book => <Spine key={book.id} book={book} actions={actions} />)}</div> :
                <div className="coverRow" style={{ gridTemplateColumns: `repeat(${row.columns},minmax(0,1fr))` }}>
                  {row.items.map(book => <ShelfCover key={book.id} book={book} actions={actions} number={by === 'series' && book.number} />)}</div>}
              <div className="plank" />
            </React.Fragment>)}
        </section>
      })}
      {!matches.length && <div className="libraryNone"><p>{t('No matching books.')}</p>
        <button type="button" className="link" onClick={() => { setQuery(''); field.current.focus() }}>{t('Clear search')}</button></div>}
    </div>
    <div className="libraryMore">
      {by === 'shelf' && <button type="button" className="menu" onClick={actions.editShelf}>
        <Icon path={actions.symbols[10]} /><span>{t('Create or update a shelf')}</span><Icon path={actions.symbols[13]} /></button>}
      <button type="button" className="menu" onClick={actions.deviceFiles}>
        <Icon path={actions.symbols[1]} /><span>{t('Files on this device')}</span><Icon path={actions.symbols[13]} /></button>
    </div>
  </div>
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
    root = target = controls = null
  },
  // Works before the Library is on screen too: the choice is kept for when it opens.
  arrange(by) { controls ? flushSync(() => controls.choose({ by })) : keep({ by }) },
  showGroup(name) { [...target?.querySelectorAll('[data-group]') || []].find(group => group.dataset.group === name)?.scrollIntoView({ block: 'start' }) },
  clearSearch() { if (controls) flushSync(() => controls.clear()) },
}
