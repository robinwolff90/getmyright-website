/* Unit-Tests "Mit Google anmelden": ID-Token-Prüfung mit gemockten JWKS, PKCE, state/nonce-Bausteine. Kein Netz, kein Google. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { b64url } from '../src/crypto.js';
import { GOOGLE, GoogleError, pkcePaar, pkceChallenge, autorisierungsUrl, codeEintauschen, jwksQuelle, pruefeIdToken } from '../src/google.js';

const te = new TextEncoder();
const CLIENT = '1234567890-abc.apps.googleusercontent.com';
const NONCE = 'nonce-abcdefghijklmnopqrstuvwxyz0123456789';
const NOW = 1_800_000_000_000;

async function neuerSchluessel(kid) {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  return { kid, priv: kp.privateKey, jwk: { kty: 'RSA', kid, use: 'sig', alg: 'RS256', n: jwk.n, e: jwk.e } };
}
async function jwt(key, payload, header = {}) {
  const h = b64url(te.encode(JSON.stringify({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header })));
  const p = b64url(te.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.priv, te.encode(h + '.' + p)));
  return h + '.' + p + '.' + b64url(sig);
}
const claims = (extra = {}) => ({
  iss: 'https://accounts.google.com', aud: CLIENT, azp: CLIENT, sub: '110169484474386276334', email: 'Max@Example.de', email_verified: true,
  nonce: NONCE, iat: Math.floor(NOW / 1000) - 10, exp: Math.floor(NOW / 1000) + 3000, ...extra,
});
const optionen = (key, extra = {}) => ({ clientId: CLIENT, nonce: NONCE, nowFn: () => NOW, holeSchluessel: async (kid) => (kid === key.kid ? key.jwk : null), ...extra });
const code = async (p) => { try { await p; return null; } catch (e) { assert.ok(e instanceof GoogleError, 'GoogleError erwartet, war: ' + e); return e.code; } };

test('ID-Token: gültiges Token wird angenommen, Rückgabe nur E-Mail und sub', async () => {
  const k = await neuerSchluessel('k1');
  const r = await pruefeIdToken(await jwt(k, claims()), optionen(k));
  assert.deepEqual(r, { email: 'Max@Example.de', sub: '110169484474386276334' });
  // Google liefert email_verified teils als String "true"
  assert.equal((await pruefeIdToken(await jwt(k, claims({ email_verified: 'true' })), optionen(k))).email, 'Max@Example.de');
  // iss ohne https:// ist ebenfalls ein gültiger Google-Aussteller
  assert.ok(await pruefeIdToken(await jwt(k, claims({ iss: 'accounts.google.com' })), optionen(k)));
});

test('ID-Token: Signatur, Schlüssel und Algorithmus werden streng geprüft', async () => {
  const k = await neuerSchluessel('k1'), fremd = await neuerSchluessel('k1');
  assert.equal(await code(pruefeIdToken(await jwt(fremd, claims()), optionen(k))), 'google_ungueltig', 'Signatur eines fremden Schlüssels mit gleicher kid');
  const gut = await jwt(k, claims());
  const [h, p, s] = gut.split('.');
  const p2 = b64url(te.encode(JSON.stringify(claims({ email: 'boese@example.de' }))));
  assert.equal(await code(pruefeIdToken(`${h}.${p2}.${s}`, optionen(k))), 'google_ungueltig', 'manipulierte Claims');
  assert.equal(await code(pruefeIdToken(await jwt(k, claims(), { kid: 'unbekannt' }), optionen(k))), 'google_ungueltig', 'unbekannte kid');
  assert.equal(await code(pruefeIdToken(await jwt(k, claims(), { alg: 'none' }), optionen(k))), 'google_ungueltig', 'alg none');
  assert.equal(await code(pruefeIdToken(await jwt(k, claims(), { alg: 'HS256' }), optionen(k))), 'google_ungueltig', 'alg HS256 (Algorithmus-Verwechslung)');
  const h0 = b64url(te.encode(JSON.stringify({ alg: 'none', typ: 'JWT' })));
  assert.equal(await code(pruefeIdToken(`${h0}.${p}.`, optionen(k))), 'google_ungueltig', 'unsigniert');
  for (const muell of ['', 'abc', 'a.b', 'a.b.c.d', '###.###.###', 'x'.repeat(9000)]) assert.equal(await code(pruefeIdToken(muell, optionen(k))), 'google_ungueltig', 'Müll: ' + muell.slice(0, 10));
});

test('ID-Token: iss, aud, exp, iat, nonce, email_verified werden geprüft', async () => {
  const k = await neuerSchluessel('k1');
  const f = async (extra, opt) => code(pruefeIdToken(await jwt(k, claims(extra)), optionen(k, opt)));
  assert.equal(await f({ iss: 'https://evil.example' }), 'google_ungueltig');
  assert.equal(await f({ aud: 'andere-client-id' }), 'google_ungueltig');
  assert.equal(await f({ aud: [CLIENT, 'zweite'], azp: 'zweite' }), 'google_ungueltig');
  assert.equal(await f({ exp: Math.floor(NOW / 1000) - 3600 }), 'google_abgelaufen');
  assert.equal(await f({ exp: Math.floor(NOW / 1000) - 30 }), null, 'kleine Uhrabweichung (60 s) wird toleriert');
  assert.equal(await f({ exp: 'morgen' }), 'google_abgelaufen');
  assert.equal(await f({ iat: Math.floor(NOW / 1000) + 3600 }), 'google_ungueltig');
  assert.equal(await f({ nonce: 'falsche-nonce-abcdefghijklmnopqrstuvwxyz' }), 'google_ungueltig', 'Replay mit fremder nonce');
  assert.equal(await f({ nonce: undefined }), 'google_ungueltig', 'nonce fehlt');
  assert.equal(await f({ email_verified: false }), 'google_email_unbestaetigt');
  assert.equal(await f({ email_verified: undefined }), 'google_email_unbestaetigt');
  assert.equal(await f({ email_verified: 'false' }), 'google_email_unbestaetigt');
  assert.equal(await f({ email: undefined }), 'google_ungueltig');
  assert.equal(await f({ sub: undefined }), 'google_ungueltig');
  assert.equal(await f({}, { nonce: '' }), 'google_ungueltig');
  assert.equal(await f({}, { clientId: '' }), 'google_ungueltig');
});

test('JWKS: Zwischenspeicher, Neuabruf bei unbekannter kid (Rotation) höchstens einmal pro Minute, Fehler sauber', async () => {
  const a = await neuerSchluessel('a'), b = await neuerSchluessel('b');
  let abrufe = 0, keys = [a.jwk], zeit = NOW;
  const fetchFn = async (url) => { abrufe++; assert.equal(url, GOOGLE.jwksUrl); return new Response(JSON.stringify({ keys }), { status: 200 }); };
  const q = jwksQuelle({ fetchFn, nowFn: () => zeit });
  assert.equal((await q('a')).kid, 'a'); assert.equal((await q('a')).kid, 'a');
  assert.equal(abrufe, 1, 'zweiter Zugriff aus dem Speicher');
  keys = [a.jwk, b.jwk];
  assert.equal(await q('b'), null, 'neue kid direkt nach Abruf: noch kein Neuabruf (Missbrauchsschutz)');
  assert.equal(abrufe, 1);
  zeit += 61 * 1000;
  assert.equal((await q('b')).kid, 'b', 'nach einer Minute wird neu geladen');
  assert.equal(abrufe, 2);
  assert.equal(await q('zzz'), null); assert.equal(abrufe, 2, 'nicht ständig neu laden');
  zeit += 2 * 3600 * 1000;
  await q('a'); assert.equal(abrufe, 3, 'nach TTL neu geladen');
  const kaputt = jwksQuelle({ fetchFn: async () => new Response('x', { status: 500 }) });
  assert.equal(await code(kaputt('a')), 'google_nicht_erreichbar');
  const offline = jwksQuelle({ fetchFn: async () => { throw new Error('netz'); } });
  assert.equal(await code(offline('a')), 'google_nicht_erreichbar');
  const quatsch = jwksQuelle({ fetchFn: async () => new Response('{"a":1}', { status: 200 }) });
  assert.equal(await code(quatsch('a')), 'google_nicht_erreichbar');
});

test('PKCE: S256 nach RFC 7636 (Anhang B) und frische Paare', async () => {
  assert.equal(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  const p1 = await pkcePaar(), p2 = await pkcePaar();
  assert.match(p1.verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(p1.challenge, await pkceChallenge(p1.verifier));
  assert.notEqual(p1.verifier, p2.verifier);
});

test('Autorisierungs-URL: Code-Flow, PKCE S256, state/nonce, nur Scope "openid email"', async () => {
  const u = new URL(autorisierungsUrl({ clientId: CLIENT, redirectUri: 'https://w.example/api/auth/google/callback', state: 'S'.repeat(43), nonce: 'N'.repeat(43), challenge: 'C'.repeat(43) }));
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  const q = u.searchParams;
  assert.equal(q.get('response_type'), 'code');
  assert.equal(q.get('scope'), 'openid email', 'Datensparsamkeit: kein profile');
  assert.equal(q.get('code_challenge_method'), 'S256');
  assert.equal(q.get('code_challenge'), 'C'.repeat(43));
  assert.equal(q.get('state'), 'S'.repeat(43)); assert.equal(q.get('nonce'), 'N'.repeat(43));
  assert.equal(q.get('client_id'), CLIENT);
  assert.equal(q.get('redirect_uri'), 'https://w.example/api/auth/google/callback');
  assert.equal(q.has('client_secret'), false, 'Secret nie in der Browser-URL');
});

test('Code-Tausch: Secret und PKCE-Verifier gehen nur serverseitig an den Token-Endpunkt', async () => {
  let gesehen;
  const ok = async (url, init) => { gesehen = { url, init, body: new URLSearchParams(init.body) }; return new Response(JSON.stringify({ id_token: 'a.b.c', access_token: 'x' }), { status: 200 }); };
  const t = await codeEintauschen({ clientId: 'cid', clientSecret: 'sec', redirectUri: 'https://r', code: 'abc', verifier: 'ver', fetchFn: ok });
  assert.equal(t, 'a.b.c');
  assert.equal(gesehen.url, GOOGLE.tokenUrl); assert.equal(gesehen.init.method, 'POST');
  assert.deepEqual(Object.fromEntries(gesehen.body), { grant_type: 'authorization_code', code: 'abc', client_id: 'cid', client_secret: 'sec', redirect_uri: 'https://r', code_verifier: 'ver' });
  const bad = async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
  assert.equal(await code(codeEintauschen({ clientId: 'c', clientSecret: 's', redirectUri: 'r', code: 'x', verifier: 'v', fetchFn: bad })), 'google_fehlgeschlagen');
  const ohneIdToken = async () => new Response('{"access_token":"x"}', { status: 200 });
  assert.equal(await code(codeEintauschen({ clientId: 'c', clientSecret: 's', redirectUri: 'r', code: 'x', verifier: 'v', fetchFn: ohneIdToken })), 'google_fehlgeschlagen');
  const netz = async () => { throw new Error('netz'); };
  assert.equal(await code(codeEintauschen({ clientId: 'c', clientSecret: 's', redirectUri: 'r', code: 'x', verifier: 'v', fetchFn: netz })), 'google_nicht_erreichbar');
});
