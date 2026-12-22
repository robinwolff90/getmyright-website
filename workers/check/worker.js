/* GetMyRight – Fragebogen-Worker für https://getmyright.de/check/
 * Route: getmyright.de/api/check*  (gleicher Ursprung wie die Seite, CSP connect-src 'self' genügt)
 * Speichert genau die Felder des Fragebogens in D1 (Zuständigkeit EU). Keine IP-Adresse, kein User-Agent.
 * Schutz: Honeypot, Zeitfalle, Ursprungsprüfung, Ratelimit pro IP (IP wird nicht gespeichert), strenge Validierung.
 * Optionale Benachrichtigung: Ist ein send_email-Binding "MAIL" vorhanden, geht eine Mail OHNE Antworten/Kontaktdaten
 * (nur "neue Anfrage #ID") an NOTIFY_TO. Sensible Angaben gehen bewusst nicht per E-Mail.
 * Löschfrist: täglicher Cron löscht Einträge, die älter als RETENTION_DAYS sind (Standard 180). */
const ALLOWED = ['https://getmyright.de', 'https://www.getmyright.de'];
const WERTE = {
  deutschland: ['ja', 'nein'],
  verlust: ['unter-1000', '1000-5000', '5000-20000', 'ueber-20000'],
  oasis: ['ja', 'nein', 'unbekannt'],
  finanzen: ['grundsicherung', 'wenig', 'regelmaessig']
};
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[^\s@<>"']{2,}$/;
const TEL_RE = /^[0-9+()\/\- .]{5,30}$/;
const EINWILLIGUNG = 'v1-2026-12-08: Kontakt + Art. 9 (OASIS, Verlust, finanzielle Situation)';

function json(obj, status, origin) {
  const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  if (origin) { h['access-control-allow-origin'] = origin; h['vary'] = 'Origin'; }
  return new Response(JSON.stringify(obj), { status: status || 200, headers: h });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('origin') || '';
    const okOrigin = ALLOWED.includes(origin) ? origin : '';
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: okOrigin ? { 'access-control-allow-origin': okOrigin, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600', 'vary': 'Origin' } : {} });
    }
    if (url.pathname !== '/api/check') return json({ success: false, error: 'not_found' }, 404);
    if (req.method !== 'POST') return json({ success: false, error: 'method' }, 405);
    if (!okOrigin) return json({ success: false, error: 'origin' }, 403);

    if (env.RL_IP) {
      const ip = req.headers.get('cf-connecting-ip') || 'x';
      const { success } = await env.RL_IP.limit({ key: ip });
      if (!success) return json({ success: false, error: 'rate_limited' }, 429, okOrigin);
    }

    let d;
    try {
      const len = Number(req.headers.get('content-length') || 0);
      if (len > 4096) return json({ success: false, error: 'invalid' }, 413, okOrigin);
      d = await req.json();
    } catch (e) { return json({ success: false, error: 'invalid' }, 400, okOrigin); }
    if (!d || typeof d !== 'object') return json({ success: false, error: 'invalid' }, 400, okOrigin);

    // Honeypot und Zeitfalle: Bots bekommen eine scheinbar erfolgreiche Antwort, gespeichert wird nichts.
    if (d.website || d.hp) return json({ success: true }, 200, okOrigin);
    if (typeof d.t !== 'number' || d.t < 3000) return json({ success: false, error: 'too_fast' }, 400, okOrigin);

    const s = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const r = {
      deutschland: s(d.deutschland, 20), verlust: s(d.verlust, 20), oasis: s(d.oasis, 20), finanzen: s(d.finanzen, 20),
      vorname: s(d.vorname, 60), email: s(d.email, 254).toLowerCase(), telefon: s(d.telefon, 30)
    };
    for (const k of Object.keys(WERTE)) if (!WERTE[k].includes(r[k])) return json({ success: false, error: 'invalid', field: k }, 400, okOrigin);
    if (!r.vorname || /[<>]/.test(r.vorname)) return json({ success: false, error: 'invalid', field: 'vorname' }, 400, okOrigin);
    if (!EMAIL_RE.test(r.email)) return json({ success: false, error: 'invalid', field: 'email' }, 400, okOrigin);
    if (r.telefon && !TEL_RE.test(r.telefon)) return json({ success: false, error: 'invalid', field: 'telefon' }, 400, okOrigin);
    if (d.einwilligung !== true || d.einwilligung_art9 !== true) return json({ success: false, error: 'consent' }, 400, okOrigin);

    const res = await env.DB.prepare(
      'INSERT INTO anfragen (deutschland, verlust, oasis, finanzen, vorname, email, telefon, einwilligung) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)'
    ).bind(r.deutschland, r.verlust, r.oasis, r.finanzen, r.vorname, r.email, r.telefon || null, EINWILLIGUNG).run();
    const id = res.meta && res.meta.last_row_id;

    if (env.MAIL && env.NOTIFY_TO) {
      try {
        await env.MAIL.send({
          from: { email: env.MAIL_FROM || 'check@getmyright.de', name: 'GetMyRight Check' },
          to: env.NOTIFY_TO,
          subject: 'Neue Anfrage über getmyright.de/check (#' + id + ')',
          text: 'Über den Check auf getmyright.de ist eine neue Anfrage eingegangen (Nr. ' + id + ').\n\nDie Angaben stehen aus Datenschutzgründen nicht in dieser E-Mail. Abruf: Cloudflare-Dashboard > D1 > gmr-check > Tabelle anfragen.'
        });
      } catch (e) { console.log('notify_failed'); }
    }
    return json({ success: true }, 200, okOrigin);
  },

  async scheduled(evt, env) {
    const days = Number(env.RETENTION_DAYS || 180);
    await env.DB.prepare("DELETE FROM anfragen WHERE erstellt < strftime('%Y-%m-%dT%H:%M:%SZ','now', ?1)").bind('-' + days + ' days').run();
  }
};
