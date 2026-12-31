import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './library.jsx'

function SignIn({ actions }) {
  const { t, inviteCode, checkInvite } = actions
  const [invitation, setInvitation] = useState(inviteCode ? 'checking' : 'required')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!inviteCode) return
    let active = true
    checkInvite(inviteCode).then(valid => {
      if (active) setInvitation(valid ? 'valid' : 'invalid')
    }).catch(() => { if (active) setInvitation('error') })
    return () => { active = false }
  }, [inviteCode, checkInvite])
  const invitationMessage = {
    required: 'New members need an invitation link.',
    checking: 'Loading…',
    valid: 'Verify your email after registering. Some invitations also require admin approval.',
    invalid: 'Invitation expired, revoked or full. Ask for a new link.',
    error: 'Could not check the invitation. Refresh to retry.',
  }
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const signup = event.nativeEvent.submitter?.value === 'signup'
    setBusy(true)
    setStatus('')
    try {
      const session = await actions.authenticate(Object.fromEntries(new FormData(form)), signup)
      if (signup) setInvitation('required')
      if (!session) setStatus('Check your email to confirm your account, then sign in.')
    } catch (error) {
      setStatus(error.message || 'Sync unavailable')
    } finally { setBusy(false) }
  }
  return <section className="account dashboardPanel">
    <h2>{t(invitation === 'valid' ? 'Join Ink & Whiskers' : 'Sign in to sync your library')}</h2>
    <p className="fine">{t('Guest books stay on this device. Signing in opens your existing library.')}</p>
    <form onSubmit={submit}>
      <label>{t('Email')}<input name="email" type="email" autoComplete="email" required /></label>
      <label>{t('Password')}<input name="password" type="password" autoComplete="current-password" minLength={8} required /></label>
      <button className="action" name="mode" value="login" disabled={busy}>{t('Sign in')}</button>
      {invitation === 'valid' && <button className="action" name="mode" value="signup" disabled={busy}>{t('Create account')}</button>}
    </form>
    <p className="fine" role="status">{t(status || invitationMessage[invitation])}</p>
  </section>
}

function ProfileForm({ actions }) {
  const { t, profile } = actions
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState('')
  const [avatar, setAvatar] = useState(null)
  const [removeAvatar, setRemoveAvatar] = useState(false)
  const [preview, setPreview] = useState('')
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function choosePhoto(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setStatus('')
    if (!file.type.startsWith('image/')) { setStatus('Choose an image file'); return }
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 512
      const context = canvas.getContext('2d')
      const side = Math.min(bitmap.width, bitmap.height)
      context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 512, 512)
      bitmap.close()
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .82))
      if (!blob || blob.size > 1024 * 1024) throw Error('Image is too large')
      setAvatar(blob); setRemoveAvatar(false); setPreview(URL.createObjectURL(blob))
    } catch (error) { setStatus(error.message || 'Could not open image') }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    setBusy('save')
    setStatus('')
    try {
      await actions.saveProfile({ ...Object.fromEntries(new FormData(form)), avatarFile: avatar, removeAvatar })
      setAvatar(null); setRemoveAvatar(false); setPreview('')
      setStatus('Profile saved')
    } catch (error) { setStatus(error.message || 'Sync unavailable') }
    finally { setBusy('') }
  }

  async function signOut() {
    if (busy) return
    setBusy('signout')
    setStatus('')
    try { await actions.signOut() }
    catch (error) { setStatus(error.message || 'Sync unavailable') }
    finally { setBusy('') }
  }
  return <section className="account dashboardPanel">
    <h2>{t('Your public profile')}</h2>
    <p className="fine">{t('Your username, bio, books and reviews are public. Quotes are private. Your photo is visible to signed-in members.')}</p>
    <form onSubmit={submit} aria-busy={busy === 'save'}>
      <div className="profilePhotoEditor">
        <Avatar person={{...profile, avatar_url: removeAvatar ? '' : preview || profile?.avatar_url}} size="large" />
        <div><label className="photoPicker">{t('Choose profile photo')}<input type="file" accept="image/*" onChange={choosePhoto} disabled={Boolean(busy)} /></label>
          {(profile?.avatar_path || avatar) && <button type="button" className="link" onClick={() => {setAvatar(null);setPreview('');setRemoveAvatar(true)}}>{t('Remove photo')}</button>}
          <p className="fine">{t('Square crop · Up to 1 MB')}</p></div>
      </div>
      <label>{t('Username')}<input name="username" required pattern="[A-Za-z0-9_]{3,30}" defaultValue={profile?.username || ''} /></label>
      <label>{t('Bio')}<textarea name="bio" defaultValue={profile?.bio || ''} /></label>
      <button className="action" disabled={Boolean(busy)}>{t(busy === 'save' ? 'Saving…' : 'Save profile')}</button>
    </form>
    <p className="fine" role="status">{t(status)}</p>
    <div className="profileAccountActions"><button type="button" className="link" onClick={signOut} disabled={Boolean(busy)}>
      {t(busy === 'signout' ? 'Signing out…' : 'Sign out')}
    </button></div>
  </section>
}

function Avatar({ person, size = '' }) {
  return <span className={'readerAvatar ' + (size ? `readerAvatar--${size}` : '')} aria-hidden="true">
    {person?.avatar_url ? <img src={person.avatar_url} alt="" /> : (person?.username || '?').slice(0, 1).toUpperCase()}
  </span>
}

function ProfileSettings({ actions }) {
  const { t, symbols, accountId, profileAccess, loadProfileAccess } = actions
  const [permissions, setPermissions] = useState(() => ({ ...profileAccess }))
  useEffect(() => {
    if (!accountId) return
    let active = true
    for (const name of ['invites', 'requests']) {
      loadProfileAccess(name).then(allowed => {
        if (active) setPermissions(current => ({ ...current, [name]: allowed }))
      })
    }
    return () => { active = false }
  }, [accountId, loadProfileAccess])
  function item(icon, label, onClick) {
    return <button type="button" className="menu" onClick={onClick}>
      <Icon path={symbols[icon]} /><span>{t(label)}</span><Icon path={symbols[13]} />
    </button>
  }
  return <section className="dashboardPanel profileSettings">
    {item(11, 'Appearance', actions.appearance)}
    {accountId && permissions.invites && item(3, 'Invitation links', actions.manageInvites)}
    {accountId && permissions.requests && item(11, 'Book requests', actions.requestInbox)}
  </section>
}

function AccountForm({ actions }) {
  if (!actions.configured) return <section className="account dashboardPanel">
    <h2>{actions.t('Reading society')}</h2>
    <p>{actions.t('Cloud mode is not configured. See the setup guide. Local library mode remains available.')}</p>
  </section>
  return actions.accountId ? <ProfileForm actions={actions} /> : <SignIn actions={actions} />
}

export function Profile({ actions }) {
  return <>
    <ProfileSettings actions={actions} />
    <AccountForm actions={actions} />
  </>
}

function Recommendation({ actions, pending, submit }) {
  return <form onSubmit={event => {
    event.preventDefault()
    const { title, message } = Object.fromEntries(new FormData(event.currentTarget))
    if (title.trim()) submit(title.trim(), message.trim())
  }}>
    <label>{actions.t('Book title')}<input name="title" required /></label>
    <label>{actions.t('Why do you recommend it?')}<textarea name="message" /></label>
    <button type="submit" className="action" disabled={pending}>{actions.t('Send recommendation')}</button>
  </form>
}

function Society({ actions }) {
  const { t, accountId, loadFriends, onFriendsChanged } = actions
  const [snapshot, setSnapshot] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [status, setStatus] = useState('')
  const [mutating, setMutating] = useState('')
  const [recommendTo, setRecommendTo] = useState('')
  const [library, setLibrary] = useState(null)
  const [query, setQuery] = useState('')
  const [confirmRemove, setConfirmRemove] = useState('')
  const [libraryLoading, setLibraryLoading] = useState(false)
  const libraryRevision = useRef(0)
  useEffect(() => {
    let active = true
    let revision = 0
    async function refresh() {
      const request = ++revision
      try {
        const result = await loadFriends()
        if (active && request === revision && result) {
          setSnapshot(result)
          setLoadError('')
        }
      } catch (error) {
        if (active && request === revision) setLoadError(error.message || 'Sync unavailable')
      }
    }
    const unsubscribe = onFriendsChanged(refresh)
    void refresh()
    return () => { active = false; unsubscribe(); libraryRevision.current++ }
  }, [loadFriends, onFriendsChanged])

  async function mutate(person, action) {
    if (mutating) return
    setMutating(person.id)
    setStatus('')
    try {
      await action()
      const updated = await loadFriends()
      if (updated) setSnapshot(updated)
    }
    catch (error) { setStatus(error.message || 'Sync unavailable') }
    finally { setMutating('') }
  }

  async function viewLibrary(person) {
    const revision = ++libraryRevision.current
    setLibrary({ person, books: null }); setLibraryLoading(true); setStatus('')
    try {
      const books = await actions.publicLibrary(person.id)
      if (revision === libraryRevision.current) setLibrary({ person, books })
    } catch (error) {
      if (revision === libraryRevision.current) setStatus(error.message || 'Sync unavailable')
    } finally { if (revision === libraryRevision.current) setLibraryLoading(false) }
  }
  const friends = new Map(snapshot?.friends.map(item => [item.sender === accountId ? item.recipient : item.sender, item]))
  const people = new Map(snapshot?.listed.map(person => [person.id, person]))
  const incoming = snapshot?.listed.filter(person => { const r = friends.get(person.id); return r && !r.accepted && r.recipient === accountId }) || []
  const connected = snapshot?.listed.filter(person => friends.get(person.id)?.accepted) || []
  const discover = snapshot?.listed.filter(person => !friends.get(person.id)?.accepted && !incoming.includes(person) && person.username.toLowerCase().includes(query.toLowerCase())) || []
  function personCard(person) {
    const relation = friends.get(person.id)
    const busy = Boolean(mutating)
    return <article className="friendCard" key={person.id}>
      <div className="friendIdentity"><Avatar person={person} /><div><h3>{person.username}</h3><p>{person.bio || t('No bio yet')}</p></div></div>
      <div className="friendActions">
        <button type="button" className="link" onClick={() => viewLibrary(person)}>{t('Library & reviews')}</button>
        {!relation ? <button type="button" className="action" disabled={busy} onClick={() => mutate(person, () => actions.friend(person.id, 'send'))}>{t('Add friend')}</button> :
          relation.accepted ? <button type="button" className="link" onClick={() => setRecommendTo(recommendTo === person.id ? '' : person.id)}>{t('Recommend book')}</button> :
          relation.recipient === accountId ? <button type="button" className="action" disabled={busy} onClick={() => mutate(person, () => actions.friend(person.id, 'accept', relation))}>{t('Accept request')}</button> : <span className="fine">{t('Request pending')}</span>}
        {relation && (confirmRemove === person.id ? <span className="friendConfirm"><span>{t('Remove this connection?')}</span><button type="button" className="link danger" disabled={busy} onClick={() => { setConfirmRemove(''); mutate(person, () => actions.friend(person.id, 'delete', relation)) }}>{t('Remove')}</button><button type="button" className="link" onClick={() => setConfirmRemove('')}>{t('Cancel')}</button></span> : <button type="button" className="link" disabled={busy} onClick={() => setConfirmRemove(person.id)}>{relation.accepted ? t('Remove friend') : t('Cancel request')}</button>)}
      </div>
      {relation?.accepted && recommendTo === person.id && <Recommendation actions={actions} pending={busy} submit={(title, message) => mutate(person, async () => { await actions.recommend(person.id, title, message); setRecommendTo(''); setStatus('Recommendation sent') })} />}
    </article>
  }
  return <section className="friendsPage">
    <div className="friendsHero dashboardPanel"><div className="friendIdentity"><Avatar person={actions.profile} size="large" /><div><p className="fine">{t('Your reading circle')}</p><h2>{actions.profile?.username}</h2><p>{actions.profile?.bio || t('Add a bio to introduce yourself')}</p></div></div><button type="button" className="link" onClick={actions.openProfile}>{t('Edit profile & photo')}</button></div>
    {(!snapshot || loadError) && <p className="fine" role="status">{t(loadError || 'Loading…')}</p>}
    {status && <p className="fine" role="status">{t(status)}</p>}
    {snapshot && <>
      {library ? <section className="dashboardPanel friendLibrary"><button type="button" className="link" onClick={() => { libraryRevision.current++; setLibrary(null); setLibraryLoading(false) }}>{t('Back to friends')}</button><div className="friendIdentity"><Avatar person={library.person} /><h2>{library.person.username} · {t('Library & reviews')}</h2></div>{libraryLoading ? <p>{t('Loading…')}</p> : library.books?.length ? library.books.map(({ id, data: book }, i) => <article className="book" key={id || i}><h3>{book.title}</h3><p>{book.author} · {book.rating || t('Unrated')}</p><p>{book.review}</p></article>) : <p>{t('No public books yet')}</p>}</section> : <>
        {incoming.length > 0 && <section className="friendsSection dashboardPanel"><h2>{t('Friend requests')} <span className="friendCount">{incoming.length}</span></h2><div className="friendList">{incoming.map(personCard)}</div></section>}
        <section className="friendsSection dashboardPanel"><h2>{t('Your friends')} <span className="friendCount">{connected.length}</span></h2>{connected.length ? <div className="friendList">{connected.map(personCard)}</div> : <p className="fine">{t('Your reading circle starts here. Find readers below.')}</p>}</section>
        <section className="friendsSection dashboardPanel"><div className="friendsSectionHead"><div><h2>{t('Discover readers')}</h2><p className="fine">{t('Find a reader by username and explore their public library.')}</p></div><label className="friendSearch">{t('Search readers')}<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('Username')} /></label></div>{discover.length ? <div className="friendList">{discover.map(personCard)}</div> : <p className="fine">{t(query ? 'No readers match your search' : 'No readers to discover yet')}</p>}</section>
        <section className="friendsSection dashboardPanel"><h2>{t('Recommendations received')}</h2>{snapshot.recs.length ? snapshot.recs.map((item, index) => <article className="friendRecommendation" key={index}><h3>{item.title}</h3><p>{item.message}</p><small>{t('From')} {people.get(item.sender)?.username || t('Reader')}</small></article>) : <p className="fine">{t('Recommendations from friends will appear here.')}</p>}</section>
      </>}
    </>}
  </section>
}

export function Friends({ actions }) {
  return actions.accountId && actions.profile ? <Society actions={actions} /> : <AccountForm actions={actions} />
}
