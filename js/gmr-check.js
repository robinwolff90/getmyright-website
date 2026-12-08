/* GetMyRight – Check (check/index.html). Sendet die vier Antworten, Vorname, E-Mail, optional Telefon und die
 * Einwilligungen per HTTPS an den Worker gmr-check (Route getmyright.de/api/check, Speicherung in Cloudflare D1, EU).
 * Schutz: Honeypot "website", Zeitfalle t. Beim Teilen wird nur der Link zum Check geteilt, nie Antworten. */
(function () {
  'use strict';
  var d = document;
  var form = d.querySelector('form[data-ck-form]');
  if (!form) return;
  var ENDPOINT = '/api/check';
  var SHARE_URL = 'https://getmyright.de/check/';
  var SHARE_TEXT = 'Bei Online-Casinos ohne deutsche Lizenz verloren? In 30 Sekunden prüfen, ob du dein Geld zurückfordern kannst: ' + SHARE_URL;
  var T0 = Date.now(), inFlight = false;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var fehler = form.querySelector('[data-ck-fehler]');
  var gs = form.querySelector('[data-ck-gs]');
  var danke = d.querySelector('[data-ck-danke]');
  var btn = form.querySelector('button[type=submit]');
  var btnText = btn.textContent;

  function wert(n) { var el = form.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ''; }
  function zeigeFehler(t) { fehler.innerHTML = ''; var p = d.createElement('p'); p.textContent = t; fehler.appendChild(p); fehler.hidden = false; fehler.setAttribute('tabindex', '-1'); fehler.focus(); }

  Array.prototype.forEach.call(form.querySelectorAll('input[name="finanzen"]'), function (r) {
    r.addEventListener('change', function () { gs.hidden = wert('finanzen') !== 'grundsicherung'; });
  });

  var MELDUNG = {
    too_fast: 'Das ging etwas zu schnell. Bitte schick das Formular in ein paar Sekunden noch einmal ab.',
    rate_limited: 'Gerade kommen sehr viele Anfragen. Bitte versuch es in einer Minute noch einmal.',
    consent: 'Bitte setz beide Haken bei der Einwilligung.',
    invalid: 'Bitte prüf deine Angaben: alle vier Fragen, Vorname und eine gültige E-Mail-Adresse.'
  };

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    fehler.hidden = true;
    var el = form.elements;
    var daten = {
      deutschland: wert('deutschland'), verlust: wert('verlust'), oasis: wert('oasis'), finanzen: wert('finanzen'),
      vorname: (el.vorname.value || '').trim(), email: (el.email.value || '').trim(), telefon: (el.telefon.value || '').trim(),
      einwilligung: el.einwilligung.checked, einwilligung_art9: el.einwilligung_art9.checked,
      website: el.website.value, t: Date.now() - T0
    };
    if (!daten.deutschland || !daten.verlust || !daten.oasis || !daten.finanzen) return zeigeFehler('Bitte beantworte alle vier Fragen.');
    if (!daten.vorname) { el.vorname.focus(); return zeigeFehler('Bitte gib deinen Vornamen an.'); }
    if (!EMAIL_RE.test(daten.email)) { el.email.focus(); return zeigeFehler('Bitte gib eine gültige E-Mail-Adresse an.'); }
    if (daten.telefon && !/^[0-9+()\/\- .]{5,30}$/.test(daten.telefon)) { el.telefon.focus(); return zeigeFehler('Bitte prüf deine Telefonnummer oder lass das Feld leer.'); }
    if (!daten.einwilligung || !daten.einwilligung_art9) return zeigeFehler(MELDUNG.consent);
    if (daten.t < 3000) return zeigeFehler(MELDUNG.too_fast);
    if (inFlight) return;
    inFlight = true; btn.disabled = true; btn.textContent = 'Wird sicher übermittelt …';
    fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(daten), credentials: 'omit' })
      .then(function (r) { return r.json().catch(function () { return { success: false, error: 'http_' + r.status }; }); })
      .then(function (res) {
        if (res && res.success === true) {
          var istGs = daten.finanzen === 'grundsicherung';
          form.reset(); form.hidden = true;
          d.querySelector('[data-ck-gs-danke]').hidden = !istGs;
          danke.hidden = false; danke.focus();
          window.scrollTo(0, danke.getBoundingClientRect().top + window.pageYOffset - 80);
        } else {
          zeigeFehler(MELDUNG[res && res.error] || 'Das hat leider nicht geklappt. Bitte versuch es später noch einmal oder schreib uns an info@getmyright.de.');
        }
      }, function () { zeigeFehler('Keine Verbindung. Bitte prüf deine Internetverbindung und versuch es noch einmal.'); })
      .then(function () { inFlight = false; btn.disabled = false; btn.textContent = btnText; });
  });

  // Teilen: nur Link + fester Text, keine Antworten
  var enc = encodeURIComponent;
  d.querySelector('[data-ck-wa]').href = 'https://wa.me/?text=' + enc(SHARE_TEXT);
  d.querySelector('[data-ck-tg]').href = 'https://t.me/share/url?url=' + enc(SHARE_URL) + '&text=' + enc('Bei Online-Casinos ohne deutsche Lizenz verloren? In 30 Sekunden prüfen, ob du dein Geld zurückfordern kannst.');
  d.querySelector('[data-ck-fb]').href = 'https://www.facebook.com/sharer/sharer.php?u=' + enc(SHARE_URL);
  var nat = d.querySelector('[data-ck-native]');
  if (navigator.share) {
    nat.hidden = false;
    nat.addEventListener('click', function () {
      navigator.share({ title: 'GetMyRight Check', text: 'Bei Online-Casinos ohne deutsche Lizenz verloren? In 30 Sekunden prüfen, ob du dein Geld zurückfordern kannst:', url: SHARE_URL }).catch(function () { /* abgebrochen */ });
    });
  }
  var kop = d.querySelector('[data-ck-kopiert]');
  d.querySelector('[data-ck-kopieren]').addEventListener('click', function () {
    var ok = function () { kop.textContent = 'Link kopiert. Jetzt einfach einfügen und abschicken.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(SHARE_URL).then(ok, function () { kop.textContent = SHARE_URL; });
    } else {
      var ta = d.createElement('textarea'); ta.value = SHARE_URL; ta.setAttribute('readonly', ''); ta.style.position = 'absolute'; ta.style.left = '-9999px';
      d.body.appendChild(ta); ta.select();
      try { d.execCommand('copy'); ok(); } catch (err) { kop.textContent = SHARE_URL; }
      d.body.removeChild(ta);
    }
  });
})();
