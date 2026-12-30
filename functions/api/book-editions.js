function bookDetails(html) {
 const scripts = html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
 for (const [, source] of scripts) {
  try {
   const book = JSON.parse(source);
   if (book['@type'] !== 'Book' || typeof book.inLanguage !== 'string') continue;
   return { language: book.inLanguage, isbn: typeof book.isbn === 'string' ? book.isbn : '' };
  } catch {
   // Apple publishes multiple structured-data blocks. Check the next one.
  }
 }
 return null;
}

async function lookup(entry, context) {
 const cache = caches.default;
 const cacheKey = new Request(new URL('/api/book-editions?cachedEdition=' + entry, context.request.url));
 const cached = await cache.match(cacheKey).catch(() => undefined);
 if (cached) return [entry, await cached.json()];
 const [country, id] = entry.split('/');
 const page = new URL('https://books.apple.com/' + country + '/book/id' + id);
 const options = {
  redirect: 'manual',
  signal: AbortSignal.timeout(6000),
 };
 let response = await fetch(page, options);
 const location = response.headers.get('Location');
 if (response.status >= 300 && response.status < 400 && location) {
  await response.body?.cancel();
  const canonical = new URL(location, page);
  if (canonical.origin !== page.origin || !canonical.pathname.startsWith('/' + country + '/book/') ||
      !canonical.pathname.endsWith('/id' + id)) return [entry, null];
  response = await fetch(canonical, options);
 }
 if (!response.ok) return [entry, null];
 const details = bookDetails(await response.text());
 if (details) {
  const json = Response.json(details, { headers: { 'Cache-Control': 'public, max-age=86400' } });
  context.waitUntil(cache.put(cacheKey, json).catch(() => {}));
 }
 return [entry, details];
}

export async function onRequestGet(context) {
 const entries = [...new Set(new URL(context.request.url).searchParams.getAll('edition'))];
 if (!entries.length || entries.length > 12 || entries.some(entry => !/^(?:us|es)\/[1-9][0-9]{0,15}$/.test(entry))) {
  return Response.json({ error: 'Invalid editions' }, { status: 400 });
 }
 const matches = await Promise.all(entries.map(entry => lookup(entry, context).catch(() => [entry, null])));
 return Response.json(Object.fromEntries(matches), {
  headers: { 'Cache-Control': 'no-store' },
 });
}
