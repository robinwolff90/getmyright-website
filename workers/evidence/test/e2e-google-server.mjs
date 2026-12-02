/* Nur für lokale Browser-Tests der Google-Anmeldung: Mock-Google (:18791) + Worker (:8787) + Seite (:8080, Backend lokal aktiv)
 * + Seite (127.0.0.2:8081, Backend leer → "Noch nicht freigeschaltet"). Kein echtes Google, keine echten Schlüssel. */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLocalWorker } from './helpers.mjs';
import { b64url, } from '../src/crypto.js';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const te = new TextEncoder();
const CLIENT_ID = 'test-client.apps.googleusercontent.com', CLIENT_SECRET = 'test-secret-nicht-echt', MOCK = 'http://127.0.0.1:18791';
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
const sitzung = { email: 'spieler@example.de', verified: true };
const codes = new Map();

http.createServer(async (req, res) => {
  const u = new URL(req.url, MOCK);
  const chunks = []; for await (const c of req) chunks.push(c);
  if (u.pathname === '/_set') { sitzung.email = u.searchParams.get('email') || sitzung.email; sitzung.verified = u.searchParams.get('verified') !== '0'; res.writeHead(200); return res.end('ok'); }
  if (u.pathname === '/certs') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ keys: [{ kty: 'RSA', kid: 'k', use: 'sig', alg: 'RS256', n: jwk.n, e: jwk.e }] })); }
  if (u.pathname === '/auth') { // "Konto gewählt": sofort zurück zum Worker
    const q = u.searchParams, code = 'c' + crypto.randomUUID();
    codes.set(code, { ...sitzung, nonce: q.get('nonce'), challenge: q.get('code_challenge') });
    const back = new URL(q.get('redirect_uri')); back.searchParams.set('code', code); back.searchParams.set('state', q.get('state'));
    res.writeHead(302, { Location: back.toString() }); return res.end();
  }
  if (u.pathname === '/token') {
    const f = Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString())), c = codes.get(f.code);
    if (!c || f.client_secret !== CLIENT_SECRET || b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(f.code_verifier || '')))) !== c.challenge) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"error":"invalid_grant"}'); }
    const now = Math.floor(Date.now() / 1000);
    const h = b64url(te.encode(JSON.stringify({ alg: 'RS256', kid: 'k', typ: 'JWT' })));
    const p = b64url(te.encode(JSON.stringify({ iss: 'https://accounts.google.com', aud: CLIENT_ID, azp: CLIENT_ID, sub: 's-' + c.email, email: c.email, email_verified: c.verified, nonce: c.nonce, iat: now, exp: now + 3000 })));
    const sig = b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, te.encode(h + '.' + p))));
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ id_token: `${h}.${p}.${sig}` }));
  }
  res.writeHead(404); res.end();
}).listen(18791, '127.0.0.1');

const w = await startLocalWorker({ port: 8787, origin: 'http://127.0.0.1:8080', kanzleien: [['Kanzlei Alpha', 'alpha@example.de']], vars: {
  GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: CLIENT_SECRET, GOOGLE_AUTH_URL: MOCK + '/auth', GOOGLE_TOKEN_URL: MOCK + '/token', GOOGLE_JWKS_URL: MOCK + '/certs' } });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const statisch = () => http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(site, path.normalize(p));
    if (!f.startsWith(site)) throw new Error('pfad');
    let body = await readFile(f);
    const ext = path.extname(f);
    if (ext === '.html') body = Buffer.from(body.toString().replaceAll('https://gmr-evidence.getmyright.workers.dev', 'http://127.0.0.1:8787').replace('; upgrade-insecure-requests', ''));
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end('404'); }
});
statisch().listen(8080, '127.0.0.1', () => console.log('BEREIT http://127.0.0.1:8080'));
statisch().listen(8081, '127.0.0.2'); // Hostname ist nicht "lokal" → evidenceEndpoint leer → Funktion inaktiv
process.on('SIGTERM', async () => { await w.stop(); process.exit(0); });
