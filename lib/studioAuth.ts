/**
 * Password check for the private Studio. The password lives in the STUDIO_PASSWORD
 * environment variable (set in Vercel). With no password set, the Studio stays closed.
 * Any username works; only the password is checked.
 */
export type StudioAccess = 'ok' | 'denied' | 'unset';

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function studioAccess(authorization: string | null): StudioAccess {
  const password = process.env.STUDIO_PASSWORD;
  if (!password) return 'unset';
  if (!authorization?.startsWith('Basic ')) return 'denied';
  try {
    const decoded = atob(authorization.slice(6));
    const given = decoded.slice(decoded.indexOf(':') + 1);
    return same(given, password) ? 'ok' : 'denied';
  } catch {
    return 'denied';
  }
}
