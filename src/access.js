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
