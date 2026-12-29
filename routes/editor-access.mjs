import { env } from "cloudflare:workers";
import { isLibraryEditor, isLibraryOwner } from "./owner.mjs";
export const dynamic = "force-dynamic";
export async function GET(request) {
    return Response.json({
        authenticated: Boolean(request.headers.get("oai-authenticated-user-id")),
        canEdit: await isLibraryEditor(request, env.OWNER_EMAIL, env.BACKUP_EDITOR_EMAIL, env.DB),
        canManageEditors: isLibraryOwner(request, env.OWNER_EMAIL),
    }, { headers: { "Cache-Control": "no-store" } });
}
