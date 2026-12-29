import { env } from "cloudflare:workers";
import { isLibraryEditor } from "./owner.mjs";
export const dynamic = "force-dynamic";
export async function GET() {
    if (!env.DB)
        return Response.json({ error: "Library unavailable." }, { status: 503 });
    const { results } = await env.DB.prepare("SELECT id, word, topic, part_of_speech, level, meaning, bot_allowed FROM word_edits ORDER BY id").all();
    const settings = await env.DB.prepare("SELECT word, allowed, bot_preference FROM word_settings ORDER BY word").all();
    return Response.json({ entries: results, settings: settings.results }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request) {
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
    const settings = data.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
        ? data.settings : null;
    const hasClassification = part !== "";
    const additionalTopics = Array.isArray(data.additional_topics) ? data.additional_topics : [];
    if (word.length < 2 || word.length > 48 || !/^[a-z]+(?:[ -][a-z]+)*$/.test(word) || topic.length > 80 || meaning.length > 500 ||
        (hasClassification && !["noun", "verb", "adjective"].includes(part)) ||
        (!hasClassification && (topic !== "" || level !== "" || meaning !== "")) ||
        !["", "A1", "A2", "B1", "B2", "C1", "C2"].includes(level) ||
        (hasClassification && typeof data.bot_allowed !== "boolean") ||
        (!hasClassification && !settings) ||
        additionalTopics.length > 50 ||
        additionalTopics.some(value => typeof value !== "string" || !value.trim() || value.trim().length > 80) ||
        (!hasClassification && additionalTopics.length > 0) ||
        (settings && (typeof settings.allowed !== "boolean" ||
            !["default", "allow", "block"].includes(String(settings.bot_preference))))) {
        return Response.json({ error: "Check the word and fields, then try again." }, { status: 400 });
    }
    const statements = [];
    if (hasClassification)
        statements.push(env.DB.prepare(`INSERT INTO word_edits (word, topic, part_of_speech, level, meaning, bot_allowed)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(word, topic, part_of_speech) DO UPDATE SET
    level = excluded.level, meaning = excluded.meaning, bot_allowed = excluded.bot_allowed`)
            .bind(word, topic, part, level, meaning, data.bot_allowed ? 1 : 0));
    for (const extraTopic of new Set(additionalTopics.map(value => value.trim()))) {
        if (extraTopic === topic)
            continue;
        statements.push(env.DB.prepare(`INSERT INTO word_edits (word, topic, part_of_speech, level, meaning, bot_allowed)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(word, topic, part_of_speech) DO NOTHING`)
            .bind(word, extraTopic, part, level, meaning, data.bot_allowed ? 1 : 0));
    }
    if (settings)
        statements.push(env.DB.prepare(`INSERT INTO word_settings (word, allowed, bot_preference)
    VALUES (?, ?, ?)
    ON CONFLICT(word) DO UPDATE SET allowed = excluded.allowed, bot_preference = excluded.bot_preference`)
            .bind(word, settings.allowed ? 1 : 0, settings.bot_preference));
    await env.DB.batch(statements);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
