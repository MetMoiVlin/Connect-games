var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// firebase-identity.mjs
var KEY_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
var decode = /* @__PURE__ */ __name((value) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))), "decode");
var bytes = /* @__PURE__ */ __name((value) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), "bytes");
async function verifyFirebaseIdentity(request, projectId, fetchKeys = fetch) {
  try {
    if (!projectId) return null;
    const authorization = request.headers.get("authorization") || "";
    if (!authorization.startsWith("Bearer ")) return null;
    const parts = authorization.slice(7).split(".");
    if (parts.length !== 3) return null;
    const header = decode(parts[0]);
    const claims = decode(parts[1]);
    const now = Math.floor(Date.now() / 1e3);
    if (header.alg !== "RS256" || !header.kid || claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}` || !claims.sub || typeof claims.sub !== "string" || claims.sub.length > 128 || typeof claims.exp !== "number" || claims.exp <= now || typeof claims.iat !== "number" || claims.iat > now || typeof claims.auth_time !== "number" || claims.auth_time > now || claims.email_verified !== true || typeof claims.email !== "string") return null;
    const response = await fetchKeys(KEY_URL);
    if (!response.ok) return null;
    const { keys } = await response.json();
    const jwk = keys.find((key2) => key2.kid === header.kid && key2.kty === "RSA");
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    return valid ? { id: claims.sub, email: claims.email.trim().toLowerCase() } : null;
  } catch {
    return null;
  }
}
__name(verifyFirebaseIdentity, "verifyFirebaseIdentity");

// routes/library.mjs
var library_exports = {};
__export(library_exports, {
  GET: () => GET,
  POST: () => POST,
  dynamic: () => dynamic
});
import { env } from "cloudflare:workers";

// routes/owner.mjs
function isLibraryOwner(request, ownerEmail) {
  const userId = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  return Boolean(userId && email && ownerEmail && email.trim().toLowerCase() === ownerEmail.trim().toLowerCase());
}
__name(isLibraryOwner, "isLibraryOwner");
async function isLibraryEditor(request, ownerEmail, backupEmail, database) {
  if (isLibraryOwner(request, ownerEmail))
    return true;
  const userId = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  if (!userId || !email || !database)
    return false;
  const record = await database.prepare("SELECT enabled FROM approved_editors WHERE email = ?").bind(email).first();
  if (record)
    return record.enabled === 1;
  return Boolean(backupEmail && email === backupEmail.trim().toLowerCase());
}
__name(isLibraryEditor, "isLibraryEditor");

// routes/library.mjs
var dynamic = "force-dynamic";
async function GET() {
  if (!env.DB)
    return Response.json({ error: "Library unavailable." }, { status: 503 });
  const { results } = await env.DB.prepare("SELECT id, word, topic, part_of_speech, level, meaning, bot_allowed FROM word_edits ORDER BY id").all();
  const settings = await env.DB.prepare("SELECT word, allowed, bot_preference FROM word_settings ORDER BY word").all();
  return Response.json({ entries: results, settings: settings.results }, { headers: { "Cache-Control": "no-store" } });
}
__name(GET, "GET");
async function POST(request) {
  if (!env.DB)
    return Response.json({ error: "Library unavailable." }, { status: 503 });
  if (!request.headers.get("oai-authenticated-user-id")) {
    return Response.json({ error: "Sign in to edit the library." }, { status: 401 });
  }
  if (!await isLibraryEditor(request, env.OWNER_EMAIL, env.BACKUP_EDITOR_EMAIL, env.DB)) {
    return Response.json({ error: "Only approved editors can edit the library." }, { status: 403 });
  }
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const data = await request.json();
  const word = typeof data.word === "string" ? data.word.trim().toLowerCase() : "";
  const topic = typeof data.topic === "string" ? data.topic.trim() : "";
  const part = typeof data.part_of_speech === "string" ? data.part_of_speech : "";
  const level = typeof data.level === "string" ? data.level : "";
  const meaning = typeof data.meaning === "string" ? data.meaning.trim() : "";
  const settings = data.settings && typeof data.settings === "object" && !Array.isArray(data.settings) ? data.settings : null;
  const hasClassification = part !== "";
  const additionalTopics = Array.isArray(data.additional_topics) ? data.additional_topics : [];
  if (word.length < 2 || word.length > 48 || !/^[a-z]+(?:[ -][a-z]+)*$/.test(word) || topic.length > 80 || meaning.length > 500 || hasClassification && !["noun", "verb", "adjective"].includes(part) || !hasClassification && (topic !== "" || level !== "" || meaning !== "") || !["", "A1", "A2", "B1", "B2", "C1", "C2"].includes(level) || hasClassification && typeof data.bot_allowed !== "boolean" || !hasClassification && !settings || additionalTopics.length > 50 || additionalTopics.some((value) => typeof value !== "string" || !value.trim() || value.trim().length > 80) || !hasClassification && additionalTopics.length > 0 || settings && (typeof settings.allowed !== "boolean" || !["default", "allow", "block"].includes(String(settings.bot_preference)))) {
    return Response.json({ error: "Check the word and fields, then try again." }, { status: 400 });
  }
  const statements = [];
  if (hasClassification)
    statements.push(env.DB.prepare(`INSERT INTO word_edits (word, topic, part_of_speech, level, meaning, bot_allowed)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(word, topic, part_of_speech) DO UPDATE SET
    level = excluded.level, meaning = excluded.meaning, bot_allowed = excluded.bot_allowed`).bind(word, topic, part, level, meaning, data.bot_allowed ? 1 : 0));
  for (const extraTopic of new Set(additionalTopics.map((value) => value.trim()))) {
    if (extraTopic === topic)
      continue;
    statements.push(env.DB.prepare(`INSERT INTO word_edits (word, topic, part_of_speech, level, meaning, bot_allowed)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(word, topic, part_of_speech) DO NOTHING`).bind(word, extraTopic, part, level, meaning, data.bot_allowed ? 1 : 0));
  }
  if (settings)
    statements.push(env.DB.prepare(`INSERT INTO word_settings (word, allowed, bot_preference)
    VALUES (?, ?, ?)
    ON CONFLICT(word) DO UPDATE SET allowed = excluded.allowed, bot_preference = excluded.bot_preference`).bind(word, settings.allowed ? 1 : 0, settings.bot_preference));
  await env.DB.batch(statements);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
__name(POST, "POST");

// routes/editors.mjs
var editors_exports = {};
__export(editors_exports, {
  GET: () => GET2,
  POST: () => POST2,
  dynamic: () => dynamic2
});
import { env as env2 } from "cloudflare:workers";
var dynamic2 = "force-dynamic";
function authorize(request) {
  if (!request.headers.get("oai-authenticated-user-id")) {
    return Response.json({ error: "Sign in to manage editors." }, { status: 401 });
  }
  if (!isLibraryOwner(request, env2.OWNER_EMAIL)) {
    return Response.json({ error: "Only the main editor can manage accounts." }, { status: 403 });
  }
  if (!env2.DB)
    return Response.json({ error: "Editor settings unavailable." }, { status: 503 });
  return null;
}
__name(authorize, "authorize");
async function GET2(request) {
  const error = authorize(request);
  if (error)
    return error;
  const result = await env2.DB.prepare("SELECT email, enabled FROM approved_editors ORDER BY email").all();
  const records = new Map(result.results.map((row) => [row.email, row.enabled === 1]));
  const backup = env2.BACKUP_EDITOR_EMAIL?.trim().toLowerCase();
  if (backup && backup !== env2.OWNER_EMAIL?.trim().toLowerCase() && !records.has(backup)) {
    records.set(backup, true);
  }
  return Response.json({ editors: [...records].filter(([, enabled]) => enabled).map(([email]) => email).sort() }, { headers: { "Cache-Control": "no-store" } });
}
__name(GET2, "GET");
async function POST2(request) {
  const error = authorize(request);
  if (error)
    return error;
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const data = await request.json();
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof data.enabled !== "boolean" || email === env2.OWNER_EMAIL?.trim().toLowerCase()) {
    return Response.json({ error: "Enter a valid additional editor email." }, { status: 400 });
  }
  await env2.DB.prepare(`INSERT INTO approved_editors (email, enabled) VALUES (?, ?)
    ON CONFLICT(email) DO UPDATE SET enabled = excluded.enabled`).bind(email, data.enabled ? 1 : 0).run();
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
__name(POST2, "POST");

// routes/editor-access.mjs
var editor_access_exports = {};
__export(editor_access_exports, {
  GET: () => GET3,
  dynamic: () => dynamic3
});
import { env as env3 } from "cloudflare:workers";
var dynamic3 = "force-dynamic";
async function GET3(request) {
  return Response.json({
    authenticated: Boolean(request.headers.get("oai-authenticated-user-id")),
    canEdit: await isLibraryEditor(request, env3.OWNER_EMAIL, env3.BACKUP_EDITOR_EMAIL, env3.DB),
    canManageEditors: isLibraryOwner(request, env3.OWNER_EMAIL)
  }, { headers: { "Cache-Control": "no-store" } });
}
__name(GET3, "GET");

// worker.mjs
var worker_default = {
  async fetch(request, env4) {
    const url = new URL(request.url);
    const routes = { "/api/library": library_exports, "/api/editors": editors_exports, "/api/editor-access": editor_access_exports };
    const route = routes[url.pathname];
    if (route) {
      const handler = route[request.method];
      if (!handler) return new Response("Method not allowed", { status: 405 });
      const headers = new Headers(request.headers);
      headers.delete("oai-authenticated-user-id");
      headers.delete("oai-authenticated-user-email");
      if (request.headers.has("authorization")) {
        const identity = await verifyFirebaseIdentity(request, env4.FIREBASE_PROJECT_ID);
        if (identity) {
          headers.set("oai-authenticated-user-id", identity.id);
          headers.set("oai-authenticated-user-email", identity.email);
        }
      }
      return handler(new Request(request, { headers }));
    }
    if (url.pathname === "/" || url.pathname === "/game") url.pathname = "/game.html";
    if (url.pathname === "/editor") url.pathname = "/editor.html";
    return env4.ASSETS.fetch(new Request(url, request));
  }
};
export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map
