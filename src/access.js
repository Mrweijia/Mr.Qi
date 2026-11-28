const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export const participantPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
export const groupPattern = /^(ibm|pc)$/;
export const roundPattern = /^[1-6]$/;

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64url(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0));
}

function invitationKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function issueInvitation({ pid, arm, session, expires }, secret) {
  const body = base64url(encoder.encode(JSON.stringify({ pid, arm, session: String(session), expires })));
  const signature = await crypto.subtle.sign('HMAC', await invitationKey(secret), encoder.encode(body));
  return body + '.' + base64url(new Uint8Array(signature));
}

export async function readInvitation(value, secret) {
  if (!secret || typeof value !== 'string' || !/^[\w-]{1,256}\.[\w-]{43}$/.test(value)) return null;
  try {
    const [body, signature] = value.split('.');
    const valid = await crypto.subtle.verify('HMAC', await invitationKey(secret), fromBase64url(signature), encoder.encode(body));
    if (!valid) return null;
    const invitation = JSON.parse(decoder.decode(fromBase64url(body)));
    const { pid, arm, session, expires } = invitation;
    if (!participantPattern.test(pid) || !groupPattern.test(arm) || !roundPattern.test(session)) return null;
    if (!Number.isSafeInteger(expires) || Date.now() >= expires) return null;
    return invitation;
  } catch {
    return null;
  }
}

export async function tokenHash(token) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function mayExport(request, configuredHashes) {
  const header = request.headers.get('Authorization') || '';
  const match = /^Bearer (ibm_export_[a-f0-9]{64})$/.exec(header);
  if (!match || !configuredHashes) return false;
  const hash = await tokenHash(match[1]);
  let valid = false;
  for (const expected of configuredHashes.split(/[\s,]+/)) {
    if (!/^[a-f0-9]{64}$/.test(expected)) continue;
    let difference = 0;
    for (let i = 0; i < 64; i++) difference |= hash.charCodeAt(i) ^ expected.charCodeAt(i);
    valid = (difference === 0) || valid;
  }
  return valid;
}
