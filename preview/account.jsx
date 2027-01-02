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

export function Avatar({ person, size = '' }) {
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
    <button type="button" className="menu" onClick={actions.switchLanguage}>
      <Icon path={symbols[6]} /><span translate="no">{actions.locale === 'es-ES' ? 'English' : 'Español'}</span><Icon path={symbols[13]} />
    </button>
    {accountId && permissions.invites && item(3, 'Invitation links', actions.manageInvites)}
    {accountId && permissions.requests && item(11, 'Book requests', actions.requestInbox)}
  </section>
}

export function AccountForm({ actions }) {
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
