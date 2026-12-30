import { createHash } from "node:crypto"
import { createClient } from "npm:@supabase/supabase-js@2"

const development = "https://nnwlptqtiewbmyblthyw.supabase.co"
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const reply = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } })

Deno.serve(async request => {
  if (Deno.env.get("SUPABASE_URL") !== development || request.method !== "POST")
    return reply(404, { error: "Unavailable" })
  const token = request.headers.get("x-iw-direct-publisher") || ""
  if (!/^[a-f0-9]{64}$/.test(token)) return reply(401, { error: "Desktop publisher required" })
  try {
    const body = await request.text()
    if (body.length > 256) return reply(400, { error: "Invalid request" })
    const { action, after = null, edition = null, language = null } = JSON.parse(body)
    if ((action !== "list" && action !== "set_language") ||
        (after !== null && (typeof after !== "string" || !uuid.test(after))) ||
        (edition !== null && (typeof edition !== "string" || !uuid.test(edition))) ||
        (language !== null && language !== "en" && language !== "es")) {
      return reply(400, { error: "Invalid request" })
    }
    const secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")
    const key = secrets.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""
    const client = createClient(development, key, { auth: { autoRefreshToken: false, persistSession: false } })
    const { data, error } = await client.rpc("iw_desktop_catalogue_languages", {
      p_digest: createHash("sha256").update(token).digest("hex"),
      p_action: action, p_after: after, p_edition: edition, p_language: language,
    })
    if (error?.code === "42501") return reply(403, { error: "Desktop publisher rejected" })
    if (error?.code === "23505") return reply(409, { error: "Edition unavailable or language already set" })
    if (error?.code === "22023") return reply(400, { error: "Invalid request" })
    if (error) return reply(503, { error: "Catalogue unavailable" })
    return reply(200, data)
  } catch {
    return reply(400, { error: "Invalid request" })
  }
})
