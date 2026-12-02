/* Google-Anmeldung (OpenID Connect, Authorization-Code-Flow mit PKCE, state und nonce) – nur WebCrypto, keine Abhängigkeiten.
 *
 * Datensparsamkeit: Es wird nur der Scope "openid email" angefragt (kein Name, kein Foto).
 * Der Worker nutzt von Google nur die verifizierte E-Mail-Adresse; das ID-Token wird nach der Prüfung verworfen.
 */
import { b64url, unb64url, randomToken, timingSafeEqualStr } from './crypto.js';

export const GOOGLE = {
  authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
  issuers: ['https://accounts.google.com', 'accounts.google.com'],
  scope: 'openid email',
};

const te = new TextEncoder();
const td = new TextDecoder();

export class GoogleError extends Error {
  constructor(code) { super(code); this.code = code; }
}

/** PKCE (RFC 7636): zufälliger Verifier (43 Zeichen) und S256-Challenge. */
export async function pkcePaar() {
  const verifier = randomToken(32);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', te.encode(verifier)));
  return { verifier, challenge };
}
export async function pkceChallenge(verifier) {
  return b64url(await crypto.subtle.digest('SHA-256', te.encode(verifier)));
}

export function autorisierungsUrl({ endpoint = GOOGLE.authUrl, clientId, redirectUri, state, nonce, challenge }) {
  const u = new URL(endpoint);
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', GOOGLE.scope);
  u.searchParams.set('state', state);
  u.searchParams.set('nonce', nonce);
  u.searchParams.set('code_challenge', challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('prompt', 'select_account');
  return u.toString();
}

/** Tauscht den Code gegen Token (Server-zu-Server, mit Client-Secret und PKCE-Verifier). Gibt das ID-Token zurück. */
export async function codeEintauschen({ endpoint = GOOGLE.tokenUrl, clientId, clientSecret, redirectUri, code, verifier, fetchFn = fetch }) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code', code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, code_verifier: verifier,
  });
  let r;
  try { r = await fetchFn(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body }); }
  catch { throw new GoogleError('google_nicht_erreichbar'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || typeof j.id_token !== 'string') throw new GoogleError('google_fehlgeschlagen');
  return j.id_token;
}

/* ---------- JWKS (öffentliche Google-Schlüssel), im Speicher zwischengelagert ---------- */
/** Liefert eine Funktion kid -> JWK. Unbekannte kid löst höchstens einmal pro Minute einen Neuabruf aus (Schlüsselrotation). */
export function jwksQuelle({ url = GOOGLE.jwksUrl, fetchFn = fetch, ttlMs = 60 * 60 * 1000, nowFn = Date.now } = {}) {
  let keys = null, geholt = 0;
  async function lade() {
    let r;
    try { r = await fetchFn(url, { headers: { Accept: 'application/json' } }); } catch { throw new GoogleError('google_nicht_erreichbar'); }
    if (!r.ok) throw new GoogleError('google_nicht_erreichbar');
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.keys)) throw new GoogleError('google_nicht_erreichbar');
    keys = j.keys; geholt = nowFn();
  }
  return async function holeSchluessel(kid) {
    if (!keys || nowFn() - geholt > ttlMs) await lade();
    let k = keys.find((x) => x.kid === kid);
    if (!k && nowFn() - geholt > 60 * 1000) { await lade(); k = keys.find((x) => x.kid === kid); }
    return k || null;
  };
}

function zerlege(idToken) {
  if (typeof idToken !== 'string' || idToken.length > 8192) throw new GoogleError('google_ungueltig');
  const p = idToken.split('.');
  if (p.length !== 3 || p.some((x) => !/^[A-Za-z0-9_-]+$/.test(x))) throw new GoogleError('google_ungueltig');
  try {
    return { header: JSON.parse(td.decode(unb64url(p[0]))), payload: JSON.parse(td.decode(unb64url(p[1]))), signed: te.encode(p[0] + '.' + p[1]), sig: unb64url(p[2]) };
  } catch { throw new GoogleError('google_ungueltig'); }
}

/**
 * Prüft ein Google-ID-Token vollständig:
 *  - Signatur (RS256) gegen die Google-JWKS (Schlüssel über kid), keine andere Algorithmen (kein "none", kein HS256)
 *  - iss = accounts.google.com, aud = eigene Client-ID, exp (mit kleiner Toleranz), iat nicht in der Zukunft
 *  - nonce = erwarteter Wert dieses Anmeldeversuchs
 *  - email vorhanden und email_verified = true
 * Rückgabe: { email, sub }
 */
export async function pruefeIdToken(idToken, { clientId, nonce, holeSchluessel, nowFn = Date.now, toleranzSek = 60 }) {
  if (!clientId || !nonce) throw new GoogleError('google_ungueltig');
  const { header, payload, signed, sig } = zerlege(idToken);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new GoogleError('google_ungueltig');
  const jwk = await holeSchluessel(header.kid);
  if (!jwk || jwk.kty !== 'RSA' || (jwk.alg && jwk.alg !== 'RS256')) throw new GoogleError('google_ungueltig');
  let key;
  try { key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']); }
  catch { throw new GoogleError('google_ungueltig'); }
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, signed);
  if (!ok) throw new GoogleError('google_ungueltig');

  const nowSek = Math.floor(nowFn() / 1000);
  if (!GOOGLE.issuers.includes(payload.iss)) throw new GoogleError('google_ungueltig');
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(clientId) || (aud.length > 1 && payload.azp !== clientId)) throw new GoogleError('google_ungueltig');
  if (typeof payload.exp !== 'number' || payload.exp + toleranzSek < nowSek) throw new GoogleError('google_abgelaufen');
  if (typeof payload.iat === 'number' && payload.iat - toleranzSek > nowSek) throw new GoogleError('google_ungueltig');
  if (typeof payload.nonce !== 'string' || !timingSafeEqualStr(payload.nonce, nonce)) throw new GoogleError('google_ungueltig');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new GoogleError('google_ungueltig');
  if (typeof payload.email !== 'string' || !payload.email) throw new GoogleError('google_ungueltig');
  if (payload.email_verified !== true && payload.email_verified !== 'true') throw new GoogleError('google_email_unbestaetigt');
  return { email: payload.email, sub: payload.sub };
}
