import { env } from "cloudflare:workers";
import { isLibraryOwner } from "./owner.mjs";
export const dynamic = "force-dynamic";
function authorize(request) {
    if (!request.headers.get("oai-authenticated-user-id")) {
        return Response.json({ error: "Sign in to manage editors." }, { status: 401 });
    }
    if (!isLibraryOwner(request, env.OWNER_EMAIL)) {
        return Response.json({ error: "Only the main editor can manage accounts." }, { status: 403 });
    }
    if (!env.DB)
        return Response.json({ error: "Editor settings unavailable." }, { status: 503 });
    return null;
}
export async function GET(request) {
    const error = authorize(request);
    if (error)
        return error;
    const result = await env.DB.prepare("SELECT email, enabled FROM approved_editors ORDER BY email").all();
    const records = new Map(result.results.map(row => [row.email, row.enabled === 1]));
    const backup = env.BACKUP_EDITOR_EMAIL?.trim().toLowerCase();
    if (backup && backup !== env.OWNER_EMAIL?.trim().toLowerCase() && !records.has(backup)) {
        records.set(backup, true);
    }
    return Response.json({ editors: [...records].filter(([, enabled]) => enabled).map(([email]) => email).sort() }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request) {
    const error = authorize(request);
    if (error)
        return error;
    if (request.headers.get("origin") !== new URL(request.url).origin) {
        return Response.json({ error: "Invalid request origin." }, { status: 403 });
    }
    const data = await request.json();
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof data.enabled !== "boolean" || email === env.OWNER_EMAIL?.trim().toLowerCase()) {
        return Response.json({ error: "Enter a valid additional editor email." }, { status: 400 });
    }
    await env.DB.prepare(`INSERT INTO approved_editors (email, enabled) VALUES (?, ?)
    ON CONFLICT(email) DO UPDATE SET enabled = excluded.enabled`)
        .bind(email, data.enabled ? 1 : 0).run();
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
