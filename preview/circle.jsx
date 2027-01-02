import React, { useEffect, useRef, useState } from 'react'
import { Cover, Icon } from './library.jsx'
import { ShelfLabel, SlidingShelf } from './dashboard.jsx'
import { AccountForm, Avatar } from './account.jsx'

const searchPath = 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5L21 21'
const libraries = new Map()

// Friends' libraries are kept for a minute, so going back and forth does not load them again.
function loadLibrary(actions, person) {
  const key = actions.accountId + ':' + person
  const saved = libraries.get(key)
  if (saved && Date.now() - saved.time < 60000) return saved.request
  const request = actions.publicLibrary(person).then(rows => rows.map(({ id, data }) => ({ ...data, id, title: String(data?.title || '') }))
    .filter(book => book.title))
  libraries.set(key, { time: Date.now(), request })
  request.catch(() => libraries.delete(key))
  return request
}

function useLibrary(actions, person, wanted = true) {
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!wanted || !person) return
    let active = true
    setResult({})
    loadLibrary(actions, person).then(books => { if (active) setResult({ books }) })
      .catch(() => { if (active) setResult({ failed: true }) })
    return () => { active = false }
  }, [actions.accountId, person, wanted])
  return result
}

function counted(books, t) {
  const reviews = books.filter(book => book.review?.trim()).length
  return books.length + ' ' + t(books.length === 1 ? 'book' : 'books') + ', ' +
    (reviews ? reviews + ' ' + t(reviews === 1 ? 'review' : 'reviews') : t('no reviews yet'))
}

const byTitle = (books, title, fold) => books?.find(book => fold(book.title) === fold(title))

function FriendShelf({ person, actions, open }) {
  const { t, jacketColours } = actions
  const row = useRef(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const seen = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setNear(true); seen.disconnect() }
    }, { rootMargin: '300px' })
    seen.observe(row.current)
    return () => seen.disconnect()
  }, [])
  const { books, failed } = useLibrary(actions, person.id, near)
  return <section ref={row} className="friendShelf">
    <button type="button" onClick={open}>
      <span className="friendName"><Avatar person={person} /><span><strong translate="no">{person.username}</strong>
        <small>{books ? books.length ? counted(books, t) : t('No public books yet') : t(failed ? 'Could not load this library' : 'Loading…')}</small></span></span>
      <span className="friendSpines" aria-hidden="true">{books?.slice(0, 7).map(book => <i key={book.id}
        style={{ width: 13 + book.title.length % 4 * 2, height: 52 + book.title.length * 7 % 23, background: jacketColours(book.title, book.author)[0] }} />)}</span>
    </button>
    <div className="plank" />
  </section>
}

function Recommendation({ rec, sender, actions }) {
  const { t, fold } = actions
  // The sender often owns the book, which tells its writer and its cover.
  const { books } = useLibrary(actions, sender?.id)
  const mine = byTitle(actions.books, rec.title, fold)
  const book = mine || byTitle(books, rec.title, fold) || { title: rec.title, author: '' }
  return <article className="recommendation">
    <div className="recommendationCover"><Cover book={book} sampleIndex={-1} /></div>
    <div>
      <small><span translate="no">{sender?.username || t('Reader')}</span> {t('recommends')}</small>
      <h2 translate="no">{rec.title}</h2>
      {book.author && <p>{book.author}</p>}
      {rec.message && <p className="recommendationWhy">“{rec.message}”</p>}
      {mine ? <button type="button" className="bookSecondary" onClick={() => actions.details(mine.id)}>{t('View in your library')}</button> :
        <button type="button" className="bookPrimary" onClick={() => actions.findBook(rec.title)}>{t('Put on my shelf')}</button>}
    </div>
  </article>
}

function RecommendForm({ actions, pending, submit }) {
  const { t } = actions
  return <form className="recommendForm" onSubmit={event => {
    event.preventDefault()
    const { title, message } = Object.fromEntries(new FormData(event.currentTarget))
    if (title.trim()) submit(title.trim(), message.trim())
  }}>
    <label>{t('Book title')}<input name="title" required autoComplete="off" list="myTitles" /></label>
    <datalist id="myTitles">{actions.books.map(book => <option key={book.id} value={book.title} />)}</datalist>
    <label>{t('Why do you recommend it?')}<textarea name="message" rows="3" /></label>
    <button type="submit" className="bookPrimary" disabled={pending}>{t('Send recommendation')}</button>
  </form>
}

function FriendBook({ book, actions }) {
  const { t, locale } = actions
  const mine = byTitle(actions.books, book.title, actions.fold)
  return <section className="openBook friendBook" aria-label={book.title}>
    <h2 translate="no">{book.title}</h2>
    <p>{[book.author, +book.rating > 0 && '★ ' + Number(book.rating).toLocaleString(locale)].filter(Boolean).join(' · ')}</p>
    {book.review?.trim() && <p className="bookReview">{book.review}</p>}
    {mine ? <button type="button" className="bookSecondary" onClick={() => actions.details(mine.id)}>{t('View in your library')}</button> :
      <button type="button" className="bookPrimary" onClick={() => actions.findBook(book.title)}>{t('Put on my shelf')}</button>}
  </section>
}

function FriendLibrary({ person, actions }) {
  const { t } = actions
  const { books, failed } = useLibrary(actions, person.id)
  const [chosen, setChosen] = useState(null)
  const [full, setFull] = useState([])
  if (!books) return <p role="status">{t(failed ? 'Could not load this library' : 'Loading…')}</p>
  if (!books.length) return <p>{t('No public books yet')}</p>
  const order = ['Reading', ...actions.statuses.filter(status => status !== 'Reading')]
  const shelves = order.map(status => ({ status, items: books.filter(book => book.status === status) }))
  shelves.push({ status: 'Other books', items: books.filter(book => !order.includes(book.status)) })
  return shelves.filter(shelf => shelf.items.length).map(({ status, items }) => {
    const shown = full.includes(status) ? items : items.slice(0, 20)
    const open = items.find(book => book.id === chosen)
    return <React.Fragment key={status}>
      <section className="bookshelf">
        <ShelfLabel title={status} count={items.length} t={t} />
        <SlidingShelf className="faces friendFaces" chosen={open?.id}>
          {shown.map(book => <button type="button" key={book.id} className="faceOut" aria-pressed={book === open}
            aria-label={[book.title, book.author].filter(Boolean).join(', ')} onClick={() => setChosen(book === open ? null : book.id)}>
            <Cover book={book} sampleIndex={-1} />
          </button>)}
          {shown.length < items.length && <button type="button" className="link" onClick={() => setFull([...full, status])}>{t('Show all')}</button>}
        </SlidingShelf>
        <div className="plank" />
      </section>
      {open && <FriendBook book={open} actions={actions} />}
    </React.Fragment>
  })
}

function PersonPage({ person, relation, actions, busy, mutate, say }) {
  const { t, accountId, friend } = actions
  const [recommending, setRecommending] = useState(false)
  const [removing, setRemoving] = useState(false)
  const incoming = relation && !relation.accepted && relation.recipient === accountId
  return <>
    <div className="friendHead"><Avatar person={person} size="large" /><div><h1 translate="no">{person.username}</h1><p>{person.bio || t('No bio yet')}</p></div></div>
    <div className="friendButtons">
      {!relation ? <button type="button" className="circleMain" disabled={busy} onClick={() => mutate(() => friend(person.id, 'send'))}>{t('Add friend')}</button> :
        relation.accepted ? <button type="button" className="circleMain" aria-expanded={recommending} onClick={() => setRecommending(!recommending)}>{t('Recommend book')}</button> :
          incoming ? <button type="button" className="circleMain" disabled={busy} onClick={() => mutate(() => friend(person.id, 'accept', relation))}>{t('Accept request')}</button> :
            <span>{t('Request pending')}</span>}
      {relation && !removing && <button type="button" className="circleQuiet" disabled={busy} onClick={() => setRemoving(true)}>
        {t(relation.accepted ? 'Remove friend' : incoming ? 'Decline' : 'Cancel request')}</button>}
    </div>
    {relation && removing && <div className="friendButtons" role="group" aria-label={t('Remove this connection?')}><span>{t('Remove this connection?')}</span>
      <button type="button" className="circleMain" disabled={busy} onClick={() => { setRemoving(false); setRecommending(false); mutate(() => friend(person.id, 'delete', relation)) }}>{t('Remove')}</button>
      <button type="button" className="circleQuiet" onClick={() => setRemoving(false)}>{t('Cancel')}</button></div>}
    {relation?.accepted && recommending && <RecommendForm actions={actions} pending={busy} submit={(title, message) =>
      mutate(async () => { await actions.recommend(person.id, title, message); setRecommending(false); say('Recommendation sent') })} />}
    <FriendLibrary key={person.id} person={person} actions={actions} />
  </>
}

function Society({ actions }) {
  const { t, accountId, loadFriends, onFriendsChanged } = actions
  const [snapshot, setSnapshot] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [allRecs, setAllRecs] = useState(false)
  const [, redraw] = useState(0)
  useEffect(() => {
    let active = true
    let revision = 0
    async function refresh() {
      const request = ++revision
      try {
        const result = await loadFriends()
        if (active && request === revision && result) { setSnapshot(result); setLoadError('') }
      } catch (error) {
        if (active && request === revision) setLoadError(error.message || 'Sync unavailable')
      }
    }
    const unsubscribe = onFriendsChanged(refresh)
    void refresh()
    return () => { active = false; unsubscribe() }
  }, [accountId])

  async function mutate(action) {
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      await action()
      const updated = await loadFriends()
      if (updated) setSnapshot(updated)
    } catch (error) { setStatus(error.message || 'Sync unavailable') }
    finally { setBusy(false) }
  }

  // A reader's page and the search are steps in the browser history, so Back returns to the Circle.
  const place = history.state?.circle || ''
  function open(next) {
    setStatus('')
    setQuery('')
    history.pushState({ ...history.state, circle: next }, '')
    redraw(count => count + 1)
    window.scrollTo(0, 0)
  }
  const relations = new Map(snapshot?.friends.map(item => [item.sender === accountId ? item.recipient : item.sender, item]))
  const people = new Map(snapshot?.listed.map(person => [person.id, person]))
  const listed = snapshot?.listed || []
  const incoming = listed.filter(person => { const item = relations.get(person.id); return item && !item.accepted && item.recipient === accountId })
  const sent = listed.filter(person => { const item = relations.get(person.id); return item && !item.accepted && item.sender === accountId })
  const friends = listed.filter(person => relations.get(person.id)?.accepted)
  const found = listed.filter(person => !relations.get(person.id)?.accepted && actions.fold(person.username).includes(actions.fold(query)))
  const person = people.get(place)
  const notices = <>
    {(!snapshot || loadError) && <p role="status">{t(loadError || 'Loading…')}</p>}
    {status && <p role="status">{t(status)}</p>}
  </>
  const back = <button type="button" className="link backToLibrary" onClick={() => history.back()}>‹ {t('Circle')}</button>
  const PersonRow = ({ person, note, children }) => <div className="personRow">
    <button type="button" onClick={() => open(person.id)}><Avatar person={person} /><span><strong translate="no">{person.username}</strong><small>{note}</small></span></button>
    {children}
  </div>

  if (person) return <div className="circle">{back}{notices}
    <PersonPage key={person.id} {...{ person, actions, busy, mutate }} say={setStatus} relation={relations.get(person.id)} /></div>

  if (place === 'find') return <div className="circle">{back}<h1>{t('Discover readers')}</h1>
    <input type="search" className="mastSearch" aria-label={t('Search readers')} placeholder={t('Username')} value={query} onChange={event => setQuery(event.target.value)} />
    {notices}
    {snapshot && <div>{found.map(item => <PersonRow key={item.id} person={item}
      note={relations.has(item.id) ? t(relations.get(item.id).sender === accountId ? 'Request pending' : 'wants to be friends') : item.bio || t('No bio yet')}>
      {!relations.has(item.id) && <button type="button" className="circleMain" disabled={busy} aria-label={t('Add friend') + ': ' + item.username}
        onClick={() => mutate(() => actions.friend(item.id, 'send'))}>{t('Add')}</button>}
    </PersonRow>)}
    {!found.length && <p>{t(query ? 'No readers match your search' : 'No readers to discover yet')}</p>}</div>}
  </div>

  const recs = snapshot ? [...snapshot.recs].reverse() : []
  const fresh = recs.filter(rec => !byTitle(actions.books, rec.title, actions.fold))
  const shownRecs = allRecs ? recs : fresh.slice(0, 2)
  return <div className="circle">
    <div className="mast"><h1>{t('Circle')}</h1>
      <button type="button" className="mastButton" aria-label={t('Discover readers')} onClick={() => open('find')}><Icon path={searchPath} /></button></div>
    {notices}
    {snapshot && <>
      {incoming.map(item => <PersonRow key={item.id} person={item} note={t('wants to be friends')}>
        <button type="button" className="circleQuiet icon" disabled={busy} aria-label={t('Decline') + ': ' + item.username}
          onClick={() => mutate(() => actions.friend(item.id, 'delete', relations.get(item.id)))}><Icon path="M6 6L18 18M18 6L6 18" /></button>
        <button type="button" className="circleMain" disabled={busy} aria-label={t('Accept') + ': ' + item.username}
          onClick={() => mutate(() => actions.friend(item.id, 'accept', relations.get(item.id)))}>{t('Accept')}</button>
      </PersonRow>)}
      {shownRecs.map((rec, index) => <Recommendation key={rec.sender + rec.title + index} rec={rec} sender={people.get(rec.sender)} actions={actions} />)}
      {!allRecs && recs.length > shownRecs.length && <button type="button" className="link" onClick={() => setAllRecs(true)}>{t('All recommendations')} ({recs.length})</button>}
      <h2>{t('Friends’ shelves')}</h2>
      {friends.length ? friends.map(item => <FriendShelf key={item.id} person={item} actions={actions} open={() => open(item.id)} />) :
        <div><p>{t('Your reading circle starts here.')}</p>
          <button type="button" className="circleMain" onClick={() => open('find')}>{t('Discover readers')}</button></div>}
      {sent.length > 0 && <div><h2>{t('Waiting for an answer')}</h2>{sent.map(item => <PersonRow key={item.id} person={item} note={t('Request pending')} />)}</div>}
    </>}
  </div>
}

export function Friends({ actions }) {
  if (actions.accountId && actions.profile) return <Society key={actions.accountId} actions={actions} />
  return <><div className="mast"><h1>{actions.t('Circle')}</h1></div><AccountForm actions={actions} /></>
}
