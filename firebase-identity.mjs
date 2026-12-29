// Verify Firebase ID tokens before using their claims for authorization.
const KEY_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const decode = value => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
const bytes = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export async function verifyFirebaseIdentity(request, projectId, fetchKeys = fetch) {
  try {
    if (!projectId) return null;
    const authorization = request.headers.get('authorization') || '';
    if (!authorization.startsWith('Bearer ')) return null;
    const parts = authorization.slice(7).split('.');
    if (parts.length !== 3) return null;
    const header = decode(parts[0]);
    const claims = decode(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== 'RS256' || !header.kid || claims.aud !== projectId ||
        claims.iss !== `https://securetoken.google.com/${projectId}` ||
        !claims.sub || typeof claims.sub !== 'string' || claims.sub.length > 128 ||
        typeof claims.exp !== 'number' || claims.exp <= now ||
        typeof claims.iat !== 'number' || claims.iat > now ||
        typeof claims.auth_time !== 'number' || claims.auth_time > now ||
        claims.email_verified !== true || typeof claims.email !== 'string') return null;
    const response = await fetchKeys(KEY_URL);
    if (!response.ok) return null;
    const { keys } = await response.json();
    const jwk = keys.find(key => key.kid === header.kid && key.kty === 'RSA');
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    return valid ? { id: claims.sub, email: claims.email.trim().toLowerCase() } : null;
  } catch { return null; }
}
