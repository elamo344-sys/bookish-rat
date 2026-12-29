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
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    setBusy(true)
    setStatus('')
    try {
      await actions.saveProfile(Object.fromEntries(new FormData(form)))
      setStatus('Profile saved')
    } catch (error) { setStatus(error.message || 'Sync unavailable') }
    finally { setBusy(false) }
  }

  async function signOut() {
    if (busy) return
    setBusy(true)
    setStatus('')
    try { await actions.signOut() }
    catch (error) { setStatus(error.message || 'Sync unavailable') }
    finally { setBusy(false) }
  }
  return <section className="account dashboardPanel">
    <h2>{t('Your public profile')}</h2>
    <p className="fine">{t('Your username, bio, books and reviews are public. Quotes are private.')}</p>
    <form onSubmit={submit}>
      <label>{t('Username')}<input name="username" required pattern="[A-Za-z0-9_]{3,30}" defaultValue={profile?.username || ''} /></label>
      <label>{t('Bio')}<textarea name="bio" defaultValue={profile?.bio || ''} /></label>
      <button className="action" disabled={busy}>{t('Save profile')}</button>
    </form>
    <button type="button" onClick={signOut} disabled={busy}>{t('Sign out')}</button>
    <p className="fine" role="status">{t(status)}</p>
  </section>
}

function ProfileSettings({ actions }) {
  const { t, symbols, accountId, loadAdmin } = actions
  const [permissions, setPermissions] = useState({})
  useEffect(() => {
    if (!accountId) return
    let active = true
    loadAdmin().then(access => { if (active) setPermissions(access) })
    return () => { active = false }
  }, [accountId, loadAdmin])
  function item(icon, label, onClick) {
    return <button type="button" className="menu" onClick={onClick}>
      <Icon path={symbols[icon]} /><span>{t(label)}</span><Icon path={symbols[13]} />
    </button>
  }
  return <section className="dashboardPanel profileSettings">
    {item(11, 'Appearance', actions.appearance)}
    {permissions.catalogue?.admin && <>
      {item(3, 'Invitation links', actions.manageInvites)}
      {item(10, 'Upload to catalogue', () => actions.publish(permissions.catalogue.ready))}
      {item(1, 'Bulk upload', () => actions.bulkPublish(permissions.catalogue.ready))}
    </>}
    {permissions.requests && item(11, 'Book requests', actions.requestInbox)}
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
    try {
      const books = await actions.publicLibrary(person.id)
      if (revision === libraryRevision.current) setLibrary({ person, books })
    } catch (error) {
      if (revision === libraryRevision.current) setStatus(error.message || 'Sync unavailable')
    }
  }
  const friends = new Map(snapshot?.friends.map(item => [item.sender === accountId ? item.recipient : item.sender, item]))
  const people = new Map(snapshot?.listed.map(person => [person.id, person]))
  return <section className="account dashboardPanel">
    <h2>{t('The reading society')}</h2>
    {(!snapshot || loadError) && <p className="fine" role="status">{t(loadError || 'Loading…')}</p>}
    {status && <p className="fine" role="status">{t(status)}</p>}
    {snapshot && <>
      <div className="grid">
        {snapshot.listed.map(person => {
          const relation = friends.get(person.id)
          const busy = Boolean(mutating)
          return <article className="book" key={person.id}>
            <h3>{person.username}</h3><p>{person.bio}</p>
            <button type="button" onClick={() => viewLibrary(person)}>{t('Library & reviews')}</button>{' '}
            {!relation ? <button type="button" disabled={busy} onClick={() => mutate(person, () => actions.friend(person.id, 'send'))}>
              {t('Add friend')}</button> :
              relation.accepted ? <button type="button" onClick={() => setRecommendTo(recommendTo === person.id ? '' : person.id)}>
                {t('Recommend book')}</button> :
                relation.recipient === accountId ? <button type="button" disabled={busy}
                  onClick={() => mutate(person, () => actions.friend(person.id, 'accept', relation))}>{t('Accept request')}</button> :
                  <span>{t('Request pending')}</span>}
            {relation && <button type="button" disabled={busy} onClick={() => mutate(person, () => actions.friend(person.id, 'delete', relation))}>
              {t('Remove / cancel')}</button>}
            {relation?.accepted && recommendTo === person.id && <Recommendation actions={actions} pending={busy}
              submit={(title, message) => mutate(person, async () => {
                await actions.recommend(person.id, title, message)
                setRecommendTo('')
                setStatus('Recommendation sent')
              })} />}
          </article>
        })}
      </div>
      <h2>{t('Recommendations received')}</h2>
      {snapshot.recs.map((item, index) => <article className="book" key={index}>
        <h3>{item.title}</h3><p>{item.message}</p><small>{t('From ' + (people.get(item.sender)?.username || 'Reader'))}</small>
      </article>)}
      <div id="publicBooks">{library && <>
        <h2>{library.person.username}’s {t('Library').toLocaleLowerCase()}</h2>
        {library.books.map(({ id, data: book }, i) => <article className="book" key={id || i}>
          <h3>{book.title}</h3><p>{book.author} · {book.rating || t('Unrated')}</p><p>{book.review}</p>
        </article>)}
      </>}</div>
    </>}
  </section>
}

export function Friends({ actions }) {
  return actions.accountId && actions.profile ? <Society actions={actions} /> : <AccountForm actions={actions} />
}
