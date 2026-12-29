export function isLibraryOwner(request, ownerEmail) {
    const userId = request.headers.get("oai-authenticated-user-id");
    const email = request.headers.get("oai-authenticated-user-email");
    return Boolean(userId && email && ownerEmail &&
        email.trim().toLowerCase() === ownerEmail.trim().toLowerCase());
}
export async function isLibraryEditor(request, ownerEmail, backupEmail, database) {
    if (isLibraryOwner(request, ownerEmail))
        return true;
    const userId = request.headers.get("oai-authenticated-user-id");
    const email = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
    if (!userId || !email || !database)
        return false;
    const record = await database.prepare("SELECT enabled FROM approved_editors WHERE email = ?")
        .bind(email).first();
    if (record)
        return record.enabled === 1;
    return Boolean(backupEmail && email === backupEmail.trim().toLowerCase());
}
