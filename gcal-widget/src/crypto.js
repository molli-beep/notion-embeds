// Small WebCrypto helpers: signed access tokens and sealed (encrypted) Google grants.
const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64url(bytes) {
  let s = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keyCache = new Map();

async function hmacKey(secret) {
  const id = 'h:' + secret;
  if (!keyCache.has(id)) {
    keyCache.set(id, crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));
  }
  return keyCache.get(id);
}

async function aesKey(secret) {
  const id = 'a:' + secret;
  if (!keyCache.has(id)) {
    keyCache.set(id, (async () => {
      const digest = await crypto.subtle.digest('SHA-256', enc.encode('gcal-grant:' + secret));
      return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    })());
  }
  return keyCache.get(id);
}

// Signed, compact token: base64url(json).base64url(hmac)
export async function sign(payload, secret) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body));
  return body + '.' + b64url(sig);
}

export async function verify(token, secret) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const dot = token.indexOf('.');
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  let sig;
  try { sig = unb64url(token.slice(dot + 1)); } catch { return null; }
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), sig, enc.encode(body));
  if (!ok) return null;
  try { return JSON.parse(dec.decode(unb64url(body))); } catch { return null; }
}

// Encrypt a small JSON object so it can travel inside an embed URL.
// With { fixed: true } the same input always gives the same output (the IV comes from an HMAC of it),
// so the builder can recognise a calendar it already picked. Use it only for short identifiers.
export async function seal(obj, secret, opts = {}) {
  const text = JSON.stringify(obj);
  const iv = opts.fixed
    ? new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey('seal-iv:' + secret), enc.encode(text))).slice(0, 12)
    : crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(text));
  const out = new Uint8Array(12 + ct.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(ct), 12);
  return b64url(out);
}

export async function unseal(str, secret) {
  if (typeof str !== 'string' || str.length > 4096) return null;
  try {
    const raw = unb64url(str);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, await aesKey(secret), raw.slice(12));
    return JSON.parse(dec.decode(pt));
  } catch {
    return null;
  }
}

// Constant-time-ish string compare for the access code.
export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
