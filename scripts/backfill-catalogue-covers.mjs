import { spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const projects = { dev: 'nnwlptqtiewbmyblthyw', production: 'dgfimhaeemkjyiwxpryb' }
const flag = process.argv[2]
const mode = process.argv[3]
const project = Object.hasOwn(projects, flag) && projects[flag]
if (!project || (mode !== undefined && mode !== '--apply') || process.argv.length > 4) {
  console.error('Usage: node scripts/backfill-catalogue-covers.mjs dev|production [--apply]')
  process.exit(1)
}

function query(sql, write = false) {
  const command = process.env.SUPABASE_CLI || 'supabase'
  const result = spawnSync(command, ['db', 'query', '--remote=' + project, write ? '--yes' : '--read-only', sql], {
    encoding: 'utf8',
    timeout: 45_000,
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' },
  })
  if (result.error || result.status !== 0) throw result.error || new Error(result.stderr.trim() || 'Catalogue query failed')
  return JSON.parse(result.stdout.slice(result.stdout.indexOf('{'))).rows
}

function words(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function shortTitle(title) {
  const marker = /\b(graphic novel|abridged|adaptation|adaptacion|novela grafica|resumen|summary|collection|omnibus|box set)\b/
  const colon = title.indexOf(':')
  const series = title.match(/\s+\([^()]*\b\d+\)$/u)
  const end = colon >= 0 ? colon : series?.index
  if (end === undefined || end === 0 || marker.test(words(title.slice(end)))) return title
  return title.slice(0, end).trim()
}

function chooseWork(book, docs) {
  const fullTitle = words(book.title)
  const baseTitle = words(shortTitle(book.title))
  const author = words(book.author.split(/\s+&\s+/)[0])
  const matches = docs.filter(doc => typeof doc.title === 'string' &&
    words(shortTitle(doc.title)) === baseTitle)
  const matchingAuthor = matches.filter(doc => author && doc.author_name?.some(name => words(name) === author))
  // Let the title lead, but avoid borrowing art from a different author with the same title.
  const uniqueTitle = matches.length === 1 && (!author || !matches[0].author_name?.length)
  let works = matchingAuthor
  if (!works.length && uniqueTitle) works = matches
  const exact = works.filter(doc => words(doc.title) === fullTitle)
  const ranked = exact.length ? exact : works
  if (ranked.length === 1) return ranked[0]
  const editions = work => Math.max(1, Number(work.edition_count) || 0)
  const total = ranked.reduce((sum, work) => sum + editions(work), 0)
  return ranked.find(work => editions(work) >= 3 * (total - editions(work)))
}

const lookups = new Map()
const imageChecks = new Map()
const headers = { 'User-Agent': 'InkAndWhiskers-Catalogue/1.0' }

async function findCover(book) {
  const title = shortTitle(book.title)
  const key = words(title)
  if (!key) return null
  if (!lookups.has(key)) {
    const params = new URLSearchParams({ title, fields: 'title,author_name,cover_i,edition_count', limit: '20' })
    const response = await fetch('https://openlibrary.org/search.json?' + params, { headers, signal: AbortSignal.timeout(12000) })
    if (!response.ok) throw new Error('Open Library search returned HTTP ' + response.status)
    lookups.set(key, (await response.json()).docs)
    await delay(1100)
  }
  const work = chooseWork(book, lookups.get(key))
  if (!Number.isSafeInteger(work?.cover_i) || work.cover_i <= 0) return null
  const cover = 'https://covers.openlibrary.org/b/id/' + work.cover_i + '-M.jpg?default=false'
  if (!imageChecks.has(cover)) {
    const response = await fetch(cover, { method: 'HEAD', headers, signal: AbortSignal.timeout(12000) })
    if (!response.ok && response.status !== 404) throw new Error('Open Library cover returned HTTP ' + response.status)
    imageChecks.set(cover, response.ok && response.headers.get('content-type')?.startsWith('image/'))
  }
  return imageChecks.get(cover) ? cover : null
}

const books = query('select id,title,author from public.catalogue_editions where published and cover_url is null order by title,id')
const changes = []
let lookupError = false
for (const book of books) {
  try {
    const cover = await findCover(book)
    if (cover) changes.push({ ...book, cover })
    console.log(cover ? 'Match: ' + book.title + ' → ' + cover : 'No reliable cover: ' + book.title)
  } catch (error) {
    lookupError = true
    console.error('Could not check ' + book.title + ': ' + error.message)
  }
}

if (mode === '--apply' && changes.length) {
  const snapshot = JSON.stringify(changes).replaceAll("'", "''")
  const updated = query(`
    update public.catalogue_editions e
    set cover_url = match.cover
    from jsonb_to_recordset('${snapshot}'::jsonb) as match(id uuid, title text, author text, cover text)
    where e.id = match.id and e.title = match.title and e.author = match.author
      and e.published and e.cover_url is null
    returning e.id
  `, true)
  console.log('Catalogue covers saved: ' + updated.length)
} else {
  console.log('Catalogue covers found: ' + changes.length)
}
if (lookupError) process.exitCode = 1
