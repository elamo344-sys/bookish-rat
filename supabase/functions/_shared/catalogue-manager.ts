import { createHash } from "node:crypto"
import { createClient } from "npm:@supabase/supabase-js@2"

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const reply = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } })

export const catalogueManager = (projectUrl: string) => async (request: Request) => {
  if (Deno.env.get("SUPABASE_URL") !== projectUrl || request.method !== "POST")
    return reply(404, { error: "Unavailable" })
  const token = request.headers.get("x-iw-direct-publisher") || ""
  if (!/^[a-f0-9]{64}$/.test(token)) return reply(401, { error: "Desktop publisher required" })
  try {
    const body = await request.text()
    if (body.length > 65_536) return reply(400, { error: "Invalid request" })
    const { action, after = null, edition = null, language = null, targets = null, title = null } = JSON.parse(body)
    const editing = action === "rename" || action === "remove"
    if (editing) {
      if (!Array.isArray(targets) || targets.length < 1 || targets.length > 100 ||
          targets.some(target => typeof target?.id !== "string" || !uuid.test(target.id) ||
            typeof target.expected_title !== "string") ||
          (action === "rename" ? typeof title !== "string" || title.length > 250 : title !== null) ||
          after !== null || edition !== null || language !== null) {
        return reply(400, { error: "Invalid edition selection or title" })
      }
    } else if ((action !== "list" && action !== "set_language") ||
      (after !== null && (typeof after !== "string" || !uuid.test(after))) ||
      (edition !== null && (typeof edition !== "string" || !uuid.test(edition))) ||
      (language !== null && language !== "en" && language !== "es") ||
      targets !== null || title !== null) {
      return reply(400, { error: "Invalid request" })
    }
    const secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}")
    const key = secrets.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""
    const client = createClient(projectUrl, key, { auth: { autoRefreshToken: false, persistSession: false } })
    const credentials = { p_digest: createHash("sha256").update(token).digest("hex"), p_action: action }
    const { data, error } = editing
      ? await client.rpc("iw_desktop_catalogue_edit", { ...credentials, p_targets: targets, p_title: title })
      : await client.rpc("iw_desktop_catalogue_languages", {
        ...credentials, p_after: after, p_edition: edition, p_language: language,
      })
    if (error?.code === "42501") return reply(403, { error: "Desktop publisher rejected" })
    if (error?.code === "23505") return reply(409, { error: "Edition unavailable or modified" })
    if (error?.code === "22023" || error?.code === "22P02") return reply(400, { error: "Invalid request" })
    if (error) return reply(503, { error: "Catalogue unavailable" })
    return reply(200, data)
  } catch {
    return reply(400, { error: "Invalid request" })
  }
}
