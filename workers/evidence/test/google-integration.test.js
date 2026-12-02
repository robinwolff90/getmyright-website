/* Integrationstests "Mit Google anmelden": echter Worker lokal (Miniflare: D1/R2), Google ist ein lokaler Mock
 * (Token-Endpunkt + JWKS mit eigenem Testschlüssel). Es wird nichts an Google oder Cloudflare gesendet. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startLocalWorker } from './helpers.mjs';
import { b64url, totpAt } from '../src/crypto.js';
import { pkceChallenge } from '../src/google.js';

const ORIGIN = 'http://127.0.0.1:8080';
const CLIENT_ID = 'test-client.apps.googleusercontent.com', CLIENT_SECRET = 'test-secret-nicht-echt';
const te = new TextEncoder();
const BINDUNG = () => b64url(crypto.getRandomValues(new Uint8Array(24)));
const ANTWORTEN = { anbieter: 'Beispiel-Casino', spielart: 'online-casino', von: 2019, bis: 2022, verlust: '10000-25000', bundesland: 'NW' };

/* ---------- Mock-Google ---------- */
let google, w, w2, key, kid = 'mock-kid-1';
const codes = new Map();      // code -> { email, verified, challenge, nonce, claims, signKey }
let letzterTausch = null;
async function neuerKey() {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  return { priv: kp.privateKey, jwk: await crypto.subtle.exportKey('jwk', kp.publicKey) };
}
async function signiere(k, payload) {
  const h = b64url(te.encode(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })));
  const p = b64url(te.encode(JSON.stringify(payload)));
  return h + '.' + p + '.' + b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k.priv, te.encode(h + '.' + p))));
}
async function startGoogle() {
  key = await neuerKey();
  const srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    if (req.url === '/certs') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ keys: [{ kty: 'RSA', kid, use: 'sig', alg: 'RS256', n: key.jwk.n, e: key.jwk.e }] }));
    }
    if (req.url === '/token' && req.method === 'POST') {
      const f = Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()));
      letzterTausch = f;
      const c = codes.get(f.code);
      const fehler = (m) => { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: m })); };
      if (!c || f.client_id !== CLIENT_ID || f.client_secret !== CLIENT_SECRET || f.grant_type !== 'authorization_code') return fehler('invalid_client');
      if (!f.code_verifier || (await pkceChallenge(f.code_verifier)) !== c.challenge) return fehler('invalid_grant'); // PKCE wirklich geprüft
      if (f.redirect_uri !== c.redirectUri) return fehler('redirect_uri_mismatch');
      codes.delete(f.code); // Code gilt einmal
      const now = Math.floor(Date.now() / 1000);
      const idToken = await signiere(c.signKey || key, {
        iss: 'https://accounts.google.com', aud: CLIENT_ID, azp: CLIENT_ID, sub: 'sub-' + c.email, email: c.email,
        email_verified: c.verified !== false, nonce: c.nonce, iat: now, exp: now + 3000, ...(c.claims || {}),
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ access_token: 'nicht-genutzt', id_token: idToken, token_type: 'Bearer' }));
    }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

before(async () => {
  google = await startGoogle();
  const gvars = { GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: CLIENT_SECRET, GOOGLE_AUTH_URL: google.base + '/auth', GOOGLE_TOKEN_URL: google.base + '/token', GOOGLE_JWKS_URL: google.base + '/certs' };
  w = await startLocalWorker({ port: 8798, kanzleien: [['Kanzlei Alpha', 'alpha@example.de']], vars: gvars });
  w2 = await startLocalWorker({ port: 8797, rateLimits: true }); // ohne Google-Secrets, mit echten Rate-Limits
});
after(async () => { if (w) await w.stop(); if (w2) await w2.stop(); if (google) google.srv.close(); });

async function api(worker, method, p, { token, body } = {}) {
  const h = { Origin: ORIGIN };
  if (token) h.Authorization = 'Bearer ' + token;
  let b; if (body !== undefined) { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
  const r = await fetch(worker.base + p, { method, headers: h, body: b });
  return { status: r.status, json: (r.headers.get('Content-Type') || '').includes('json') ? await r.json() : null };
}
const A = (m, p, o) => api(w, m, p, o);
const sql = (q) => JSON.parse(execFileSync(path.join(process.cwd(), 'node_modules/.bin/wrangler'), ['d1', 'execute', 'DB', '--local', '--persist-to', w.state, '--json', '--command', q], { cwd: process.cwd(), stdio: 'pipe', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } }).toString())[0].results;

/** Kompletter Ablauf bis zum Ticket. opt.* steuert, was der Mock-Google liefert. */
async function googleLauf({ zweck, email, token, bindung = BINDUNG(), verified, claims, signKey, nonceFalsch, googleFehler, vorStart }) {
  const st = await A('POST', '/api/auth/google/start', { token, body: { zweck, bindung, turnstile: 'x' } });
  if (st.status !== 200) return { start: st };
  const u = new URL(st.json.url);
  const q = u.searchParams;
  const code = 'code-' + crypto.randomUUID();
  if (!googleFehler) codes.set(code, { email, verified, claims, signKey, challenge: q.get('code_challenge'), nonce: nonceFalsch ? 'x'.repeat(43) : q.get('nonce'), redirectUri: q.get('redirect_uri') });
  const cb = new URL(w.base + '/api/auth/google/callback');
  cb.searchParams.set('state', q.get('state'));
  if (googleFehler) cb.searchParams.set('error', googleFehler); else cb.searchParams.set('code', code);
  const r = await fetch(cb, { redirect: 'manual' });
  const loc = new URL(r.headers.get('Location'));
  const frag = new URLSearchParams(loc.hash.slice(1));
  return { start: st, url: u, status: r.status, loc, frag, ticket: frag.get('ticket'), fehler: frag.get('fehler'), bindung, state: q.get('state'), cb };
}
async function spielerEntwurf() {
  const r = await A('POST', '/api/spieler/fall', { body: { antworten: ANTWORTEN, einwilligung: true, einwilligungVersion: '2026-11-27', turnstile: 'x' } });
  assert.equal(r.status, 200); return r.json;
}
const abschluss = (g, extra = {}) => A('POST', '/api/auth/google/abschluss', { body: { ticket: g.ticket, bindung: g.bindung, ...extra } });

test('Ohne Google-Secrets: Anmeldung ist aus (503), Rate-Limit wie beim Magic-Link, nichts anderes ändert sich', async () => {
  let r = await api(w2, 'POST', '/api/auth/google/start', { body: { zweck: 'spieler_login', bindung: BINDUNG(), turnstile: 'x' } });
  assert.equal(r.status, 503); assert.equal(r.json.fehler, 'google_nicht_eingerichtet');
  const cb = await fetch(w2.base + '/api/auth/google/callback?state=' + 'a'.repeat(30), { redirect: 'manual' });
  assert.equal(cb.status, 302); assert.match(cb.headers.get('Location'), /#z=google&fehler=google_nicht_eingerichtet$/);
  let n429 = 0;
  for (let i = 0; i < 14; i++) { r = await api(w2, 'POST', '/api/auth/google/start', { body: { zweck: 'spieler_login', bindung: BINDUNG() } }); if (r.status === 429) n429++; }
  assert.ok(n429 >= 1, 'RL_AUTH greift auch beim Google-Start (' + n429 + 'x 429)');
});

test('Start: Eingaben streng, URL ohne Secret, nur openid email, PKCE + state + nonce, Bestätigen braucht Entwurfs-Sitzung', async () => {
  assert.equal((await A('POST', '/api/auth/google/start', { body: { zweck: 'admin', bindung: BINDUNG() } })).status, 400);
  assert.equal((await A('POST', '/api/auth/google/start', { body: { zweck: 'spieler_login', bindung: 'kurz' } })).status, 400);
  assert.equal((await A('POST', '/api/auth/google/start', { body: { zweck: 'spieler_bestaetigen', bindung: BINDUNG() } })).status, 401, 'ohne Entwurfs-Sitzung');
  const g = await googleLauf({ zweck: 'spieler_login', email: 'niemand@example.de' });
  const q = g.url.searchParams;
  assert.equal(g.url.origin + g.url.pathname, google.base + '/auth');
  assert.equal(q.get('scope'), 'openid email'); assert.equal(q.get('response_type'), 'code'); assert.equal(q.get('code_challenge_method'), 'S256');
  assert.equal(q.get('client_id'), CLIENT_ID); assert.match(q.get('state'), /^[A-Za-z0-9_-]{43}$/); assert.match(q.get('nonce'), /^[A-Za-z0-9_-]{43}$/);
  assert.ok(!g.url.toString().includes(CLIENT_SECRET));
  assert.equal(q.get('redirect_uri'), w.base + '/api/auth/google/callback');
  assert.equal(g.status, 302); assert.equal(g.loc.origin + g.loc.pathname, ORIGIN + '/spieler/fall.html');
  assert.equal(sql('SELECT COUNT(*) AS n FROM oauth_tickets')[0].n, 1, 'Ticket wartet auf Abschluss');
  assert.ok(g.ticket, 'Ticket statt Sitzung in der Rückleitung');
  assert.ok(!g.loc.search && !g.loc.href.includes('sitzung'), 'keine Sitzung in der URL');
  assert.equal(letzterTausch.redirect_uri, q.get('redirect_uri')); assert.equal(letzterTausch.client_secret, CLIENT_SECRET);
  assert.equal((await abschluss(g)).status, 404, 'Ticket eingelöst (für diese Adresse gibt es noch keinen Fall)');
});

test('Spieler: Fall zuerst, E-Mail per Google bestätigen → Fall offen, Konto = E-Mail, Audit-Eintrag', async () => {
  const d = await spielerEntwurf();
  const g = await googleLauf({ zweck: 'spieler_bestaetigen', token: d.sitzung, email: 'Spieler@Example.de' });
  assert.ok(g.ticket, JSON.stringify(g.fehler));
  const r = await abschluss(g);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.fallId, d.fallId);
  const f = await A('GET', '/api/spieler/faelle', { token: r.json.sitzung });
  assert.equal(f.json.faelle.length, 1); assert.equal(f.json.faelle[0].status, 'offen'); assert.equal(f.json.faelle[0].bestaetigt, true);
  assert.equal((await A('GET', '/api/spieler/faelle', { token: d.sitzung })).status, 401, 'Entwurfs-Sitzung endet');
  const audit = sql("SELECT actor_kind, actor_id, action, case_id FROM audit WHERE action IN ('login_google','email_bestaetigt') ORDER BY id");
  assert.deepEqual(audit.map((a) => a.action), ['email_bestaetigt', 'login_google']);
  assert.ok(audit.every((a) => a.actor_id === d.fallId && a.actor_kind === 'spieler'), 'Audit ohne E-Mail, nur Fall-ID');
  // Zwischenstände enthalten keine Klartext-E-Mail und sind nach Gebrauch weg
  assert.equal(JSON.stringify(sql('SELECT * FROM oauth_tickets')).includes('example'), false);
  assert.equal(sql('SELECT COUNT(*) AS n FROM oauth_tickets')[0].n, 0);
  assert.equal(sql('SELECT COUNT(*) AS n FROM oauth_states')[0].n, 0);
});

test('Spieler: späterer Google-Login verknüpft mit bestehendem Konto (kein Doppelkonto), auch Magic-Link-Konto', async () => {
  const g = await googleLauf({ zweck: 'spieler_login', email: 'spieler@example.de' }); // andere Schreibweise der gleichen E-Mail
  const r = await abschluss(g);
  assert.equal(r.status, 200);
  const f = await A('GET', '/api/spieler/faelle', { token: r.json.sitzung });
  assert.equal(f.json.faelle.length, 1, 'gleiches Konto, gleicher Fall');
  // Zweiter Fall, diesmal per Magic-Link bestätigt → Google-Login sieht beide Fälle
  const d2 = await spielerEntwurf();
  let m = await A('POST', `/api/spieler/fall/${d2.fallId}/bestaetigung`, { token: d2.sitzung, body: { email: 'spieler@example.de' } });
  m = await A('POST', '/api/spieler/bestaetigen', { body: { email: 'spieler@example.de', code: m.json.devCode } });
  assert.equal(m.status, 200);
  const g2 = await googleLauf({ zweck: 'spieler_login', email: 'spieler@example.de' });
  const f2 = await A('GET', '/api/spieler/faelle', { token: (await abschluss(g2)).json.sitzung });
  assert.equal(f2.json.faelle.length, 2);
  // Dritter Fall per Google, selbe Adresse: weiterhin ein Konto
  const d3 = await spielerEntwurf();
  const g3 = await googleLauf({ zweck: 'spieler_bestaetigen', token: d3.sitzung, email: 'spieler@example.de' });
  const f3 = await A('GET', '/api/spieler/faelle', { token: (await abschluss(g3)).json.sitzung });
  assert.equal(f3.json.faelle.length, 3);
  assert.equal(sql("SELECT COUNT(DISTINCT email_hash) AS n FROM cases WHERE email_hash IS NOT NULL")[0].n, 1, 'genau ein Konto (eine E-Mail)');
  // Google-Login ohne vorhandenen Fall: kein Konto aus dem Nichts (Fall zuerst, Konto später)
  const leer = await googleLauf({ zweck: 'spieler_login', email: 'neu@example.de' });
  const r0 = await abschluss(leer);
  assert.equal(r0.status, 404); assert.equal(r0.json.fehler, 'kein_fall');
});

test('Sicherheit: Ticket nur einmal, nur mit Bindung des Browsers, state nur einmal', async () => {
  const g = await googleLauf({ zweck: 'spieler_login', email: 'spieler@example.de' });
  const falsch = await A('POST', '/api/auth/google/abschluss', { body: { ticket: g.ticket, bindung: BINDUNG() } });
  assert.equal(falsch.status, 403, 'untergeschobenes Ticket ohne passende Bindung');
  assert.equal((await abschluss(g)).status, 200, 'richtige Bindung klappt danach noch');
  const nochmal = await abschluss(g);
  assert.equal(nochmal.status, 400); assert.equal(nochmal.json.fehler, 'google_abgelaufen');
  const wieder = await fetch(g.cb, { redirect: 'manual' }); // gleicher state, zweiter Aufruf
  assert.match(wieder.headers.get('Location'), /fehler=google_ungueltig/);
  const frei = await fetch(w.base + '/api/auth/google/callback?state=' + 'x'.repeat(43) + '&code=abc', { redirect: 'manual' });
  assert.match(frei.headers.get('Location'), /fehler=google_ungueltig/, 'erfundener state');
  const ohne = await fetch(w.base + '/api/auth/google/callback', { redirect: 'manual' });
  assert.match(ohne.headers.get('Location'), /fehler=google_ungueltig/);
  assert.equal((await A('POST', '/api/auth/google/abschluss', { body: { ticket: 'zu-kurz', bindung: BINDUNG() } })).status, 400);
});

test('Sicherheit: unbestätigte E-Mail, falsche nonce, fremde Signatur, falscher aud, abgelaufen, Abbruch bei Google', async () => {
  const fehler = async (opt) => { const g = await googleLauf({ zweck: 'spieler_login', email: 'spieler@example.de', ...opt }); assert.equal(g.ticket, null, 'kein Ticket'); return g.fehler; };
  assert.equal(await fehler({ verified: false }), 'google_email_unbestaetigt');
  assert.equal(await fehler({ nonceFalsch: true }), 'google_ungueltig');
  assert.equal(await fehler({ signKey: await neuerKey() }), 'google_ungueltig', 'Token mit fremdem Schlüssel signiert');
  assert.equal(await fehler({ claims: { aud: 'andere-app' } }), 'google_ungueltig');
  assert.equal(await fehler({ claims: { iss: 'https://evil.example' } }), 'google_ungueltig');
  assert.equal(await fehler({ claims: { exp: Math.floor(Date.now() / 1000) - 3600 } }), 'google_abgelaufen');
  assert.equal(await fehler({ googleFehler: 'access_denied' }), 'google_abgebrochen');
  assert.equal(await fehler({ googleFehler: 'server_error' }), 'google_fehlgeschlagen');
  // Falscher Code-Verifier (PKCE): Mock-Google lehnt ab → kein Ticket
  const vorher = sql("SELECT COUNT(*) AS n FROM sessions WHERE kind='spieler' AND subject LIKE 'e:%'")[0].n;
  const st = await A('POST', '/api/auth/google/start', { body: { zweck: 'spieler_login', bindung: BINDUNG(), turnstile: 'x' } });
  const q = new URL(st.json.url).searchParams;
  codes.set('pkce-test', { email: 'spieler@example.de', challenge: 'A'.repeat(43), nonce: q.get('nonce'), redirectUri: q.get('redirect_uri') });
  const r = await fetch(`${w.base}/api/auth/google/callback?state=${q.get('state')}&code=pkce-test`, { redirect: 'manual' });
  assert.match(r.headers.get('Location'), /fehler=google_fehlgeschlagen/);
  assert.equal(sql("SELECT COUNT(*) AS n FROM sessions WHERE kind='spieler' AND subject LIKE 'e:%'")[0].n, vorher, 'durch Fehlversuche entstand keine zusätzliche Sitzung');
});

test('Kanzlei: Google ersetzt nur den E-Mail-Code, Pflicht-2FA bleibt; Gerät merken wie bisher', async () => {
  let g = await googleLauf({ zweck: 'kanzlei_login', email: 'alpha@example.de' });
  assert.equal(g.loc.origin + g.loc.pathname, ORIGIN + '/kanzlei/faelle.html');
  let r = await abschluss(g);
  assert.equal(r.status, 200);
  assert.equal(r.json.schritt, 'totp_einrichten', 'erste Anmeldung: TOTP einrichten, keine Sitzung allein durch Google');
  assert.ok(!r.json.sitzung && r.json.zwischen);
  assert.equal((await A('GET', '/api/kanzlei/faelle', { token: r.json.zwischen })).status, 401, 'Zwischen-Token ist keine Sitzung');
  const secret = r.json.secret;
  let t = await A('POST', '/api/kanzlei/login/totp', { body: { zwischen: r.json.zwischen, code: '000000' } });
  assert.equal(t.status, 400, 'falscher TOTP-Code');
  t = await A('POST', '/api/kanzlei/login/totp', { body: { zwischen: r.json.zwischen, code: await totpAt(secret, Math.floor(Date.now() / 30000)), merken: true } });
  assert.equal(t.status, 200); assert.equal(t.json.schritt, 'fertig'); assert.ok(t.json.geraet);
  assert.equal((await A('GET', '/api/kanzlei/faelle', { token: t.json.sitzung })).status, 200);
  // Zweiter Google-Login ohne Geräte-Token: TOTP wieder Pflicht
  g = await googleLauf({ zweck: 'kanzlei_login', email: 'alpha@example.de' });
  r = await abschluss(g);
  assert.equal(r.json.schritt, 'totp'); assert.ok(!r.json.sitzung);
  // Mit gültigem, gemerktem Gerät: wie beim Magic-Link ohne erneuten TOTP
  g = await googleLauf({ zweck: 'kanzlei_login', email: 'alpha@example.de' });
  r = await abschluss(g, { geraet: t.json.geraet });
  assert.equal(r.json.schritt, 'fertig'); assert.ok(r.json.sitzung);
  // Gerät einer anderen/erfundenen Art hilft nicht
  g = await googleLauf({ zweck: 'kanzlei_login', email: 'alpha@example.de' });
  r = await abschluss(g, { geraet: 'x'.repeat(43) });
  assert.equal(r.json.schritt, 'totp');
  // Unbekannte Adresse: keine Kanzlei, kein Zugang – auch nicht über den Spieler-Zweck
  g = await googleLauf({ zweck: 'kanzlei_login', email: 'fremd@example.de' });
  r = await abschluss(g);
  assert.equal(r.status, 403);
  const audit = sql("SELECT actor_kind, action FROM audit WHERE action = 'login_google' AND actor_kind = 'kanzlei'");
  assert.equal(audit.length, 4, 'jeder Google-Login (erfolgreiche Identität) ist protokolliert');
});

test('Kanzlei-Mail über den Spieler-Zweck ergibt keinen Kanzlei-Zugang', async () => {
  const g = await googleLauf({ zweck: 'spieler_login', email: 'alpha@example.de' });
  const r = await abschluss(g);
  assert.equal(r.status, 404); assert.ok(!r.json.sitzung && !r.json.zwischen);
});
