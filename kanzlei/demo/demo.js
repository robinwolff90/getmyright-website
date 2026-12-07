/* GetMyRight · Kanzlei-Demo – reine Vorschau, alle Daten erfunden, nichts wird gespeichert oder gesendet. */
(function () {
  'use strict';
  var SCREENS = {
    'start': { b: 'start' },
    'sp-einwilligung': { b: 'spieler', step: 1 }, 'sp-fragen': { b: 'spieler', step: 1 }, 'sp-fall': { b: 'spieler', step: 1 },
    'ka-login': { b: 'kanzlei', step: 2 }, 'ka-liste': { b: 'kanzlei', step: 2 }, 'ka-fall': { b: 'kanzlei', step: 2 },
    'ka-daten': { b: 'kanzlei', step: 3 }, 'ka-status': { b: 'kanzlei', step: 3 }, 'ka-akte': { b: 'kanzlei', step: 3 },
    'kanaele': { b: 'kanaele' }, 'admin': { b: 'admin' }
  };
  var CASES = [
    { id: 'GMR-1042', anb: 'Beispiel-Casino A', land: 'Nordrhein-Westfalen', art: 'Online-Casino', lic: 'Malta (MGA)', zeit: '2019–2022', verl: 'hoch', mein: true, st: 'offen' },
    { id: 'GMR-1043', anb: 'Beispiel-Sportwetten B', land: 'Bayern', art: 'Sportwetten', lic: 'Curaçao', zeit: '2020–2023', verl: 'mittel', st: 'andere' },
    { id: 'GMR-1047', anb: 'Beispiel-Slots C', land: 'Hessen', art: 'Slots', lic: 'Malta (MGA)', zeit: '2018–2021', verl: 'hoch', st: 'offen' },
    { id: 'GMR-1051', anb: 'Anbieter unbekannt', land: 'Niedersachsen', art: 'Online-Casino', lic: 'unbekannt', zeit: '—', verl: '—', st: 'offen' },
    { id: 'GMR-1055', anb: 'Beispiel-Poker D', land: 'Baden-Württemberg', art: 'Poker', lic: 'Gibraltar', zeit: '2017–2020', verl: 'mittel', st: 'andere' },
    { id: 'GMR-1058', anb: 'Beispiel-Casino E', land: 'Berlin', art: 'Online-Casino', lic: 'Curaçao', zeit: '2021–2023', verl: 'sehr hoch', st: 'offen' },
    { id: 'GMR-1060', anb: 'Beispiel-Slots F', land: 'Sachsen', art: 'Slots', lic: 'Malta (MGA)', zeit: '2019–2020', verl: 'niedrig', st: 'offen' },
    { id: 'GMR-1063', anb: 'Beispiel-Sportwetten G', land: 'Hamburg', art: 'Sportwetten', lic: 'Isle of Man', zeit: '2016–2019', verl: 'mittel', st: 'offen' }
  ];
  var S;
  function reset() {
    S = { created: false, sel: 'GMR-1042', fields: { spielart: true, zeitraum: true, lizenz: false }, log: [], k: {}, n: 0 };
    CASES.forEach(function (c) { c.st = (c.id === 'GMR-1043' || c.id === 'GMR-1055') ? 'andere' : 'offen'; S.k[c.id] = 'none'; });
    ['login-2'].forEach(function (i) { hide(i, true); }); hide('login-1', false);
    var cb = $('chk-einw'); if (cb) { cb.checked = false; }
    var be = $('btn-einw'); if (be) { be.disabled = true; }
  }
  function $(id) { return document.getElementById(id); }
  function hide(id, v) { var e = $(id); if (e) e.hidden = v; }
  function cs(id) { return CASES.filter(function (c) { return c.id === id; })[0]; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function stamp() { S.n++; var m = 12 + S.n * 23, h = 14 + Math.floor(m / 60), d = 3 + Math.floor((h - 14) / 24); h = 14 + ((h - 14) % 24); return ('0' + d).slice(-2) + '.12.2026, ' + h + ':' + ('0' + (m % 60)).slice(-2) + ' Uhr (Beispiel)'; }
  function log(id, who, title, cls) { S.log.push({ id: id, who: who, title: title, cls: cls || '', t: stamp() }); }
  function badge(st) {
    return { offen: '<span class="badge ok">offen</span>', uebernommen: '<span class="badge info">von Ihnen übernommen</span>', angenommen: '<span class="badge ok">Mandat angenommen</span>',
      abgelehnt: '<span class="badge err">für Sie ausgeschlossen</span>', andere: '<span class="badge grau">in Bearbeitung</span>', zurueckgezogen: '<span class="badge grau">vom Spieler zurückgezogen</span>' }[st];
  }
  function timeline(el, id, who) {
    var items = S.log.filter(function (l) { return l.id === id && (l.who === 'both' || l.who === who); });
    el.innerHTML = items.map(function (l) { return '<li class="' + l.cls + '"><b>' + esc(l.title) + '</b><small>' + esc(l.t) + '</small></li>'; }).join('') || '<li><b>Noch keine Ereignisse</b><small>Zuerst in Schritt 1 einen Fall anlegen.</small></li>';
  }

  /* ---------- Rendering ---------- */
  function renderListe() {
    var f = S.fields, h = '<tr><th>Fall-ID</th><th>Anbieter</th><th>Bundesland</th><th>Name / Kontakt</th>' + (f.spielart ? '<th>Spielart</th>' : '') + (f.zeitraum ? '<th>Zeitraum</th>' : '') + (f.lizenz ? '<th>Lizenzsitz</th>' : '') + '<th>Verlusthöhe</th><th>Status</th><th></th></tr>';
    document.querySelector('#tab-liste thead').innerHTML = h;
    document.querySelector('#tab-liste tbody').innerHTML = CASES.map(function (c) {
      var cls = c.mein ? 'mein' : (c.st === 'abgelehnt' ? 'aus' : (c.st === 'andere' || c.st === 'zurueckgezogen' ? 'zu' : ''));
      var act = (c.st === 'offen') ? '<button type="button" class="btn btn--klein" data-open="' + c.id + '">Ansehen</button>' : ((c.st === 'uebernommen' || c.st === 'angenommen') ? '<button type="button" class="btn btn--klein btn--sek" data-open="' + c.id + '">Öffnen</button>' : '');
      return '<tr class="' + cls + '"><td class="id">' + c.id + (c.mein ? '<br><span class="badge warn" style="margin-top:.3rem">Ihr Demo-Fall</span>' : '') + '</td><td>' + esc(c.anb) + '</td><td>' + esc(c.land) + '</td><td><span class="geschwaerzt" aria-label="geschwärzt">xxxxxxxxxx</span></td>' +
        (f.spielart ? '<td>' + esc(c.art) + '</td>' : '') + (f.zeitraum ? '<td>' + esc(c.zeit) + '</td>' : '') + (f.lizenz ? '<td>' + esc(c.lic) + '</td>' : '') +
        '<td class="verlust">' + esc(c.verl) + '</td><td>' + badge(c.st) + '</td><td>' + act + '</td></tr>';
    }).join('');
    $('anz-faelle').textContent = CASES.length;
  }
  function dl(pairs) { return pairs.map(function (p) { return '<dt>' + p[0] + '</dt><dd>' + p[1] + '</dd>'; }).join(''); }
  function renderFall() {
    var c = cs(S.sel);
    document.querySelectorAll('.fid').forEach(function (e) { e.textContent = c.id; });
    $('fall-vorab').innerHTML = dl([['Anbieter', esc(c.anb)], ['Bundesland', esc(c.land)], ['Verlusthöhe (Einschätzung)', esc(c.verl)], ['Spielart', esc(c.art)], ['Zeitraum', esc(c.zeit)], ['Status', badge(c.st)]]);
  }
  function renderDaten() {
    var c = cs(S.sel), k = S.k[c.id];
    document.querySelectorAll('.fid').forEach(function (e) { e.textContent = c.id; });
    $('k4-badge').outerHTML = '<span id="k4-badge" class="badge ' + ({ uebernommen: 'info', angenommen: 'ok', abgelehnt: 'err', zurueckgezogen: 'grau' }[c.st] || 'info') + '">' + ({ uebernommen: 'von Ihnen übernommen', angenommen: 'Mandat angenommen', abgelehnt: 'abgelehnt', zurueckgezogen: 'zurückgezogen', offen: 'noch nicht übernommen' }[c.st]) + '</span>';
    $('fall-voll').innerHTML = dl([['Anbieter', esc(c.anb)], ['Spielart', esc(c.art)], ['Zeitraum', esc(c.zeit)], ['Verlusthöhe (Einschätzung)', esc(c.verl)], ['Bundesland', esc(c.land)], ['Lizenzsitz', esc(c.lic)], ['Belege', '3 Beispiel-Dateien'], ['Einwilligung zur Weitergabe', 'liegt vor (Schritt 1)']]);
    var box = '';
    if (k === 'none') box = '<div class="gesperrt"><strong>Noch nicht freigegeben.</strong><br><span class="klein">Name und Kontaktdaten erhalten Sie nur, wenn die Person separat zustimmt.</span></div><div class="knoepfe"><button type="button" class="btn btn--sek btn--klein" data-act="kontakt-anfragen">Kontaktfreigabe anfragen</button></div>';
    else if (k === 'angefragt') box = '<div class="hinweisbox warn">Anfrage gesendet. Die Person muss gesondert zustimmen.</div><div class="knoepfe"><button type="button" class="btn btn--sek btn--klein" data-act="kontakt-ja">Demo: Person stimmt zu</button><button type="button" class="btn btn--sek btn--klein" data-act="kontakt-nein">Demo: Person lehnt ab</button></div>';
    else if (k === 'erteilt') box = '<div class="hinweisbox ok"><strong>Einwilligung der Person liegt vor.</strong></div><dl class="daten mt"><dt>Name</dt><dd>Beispiel-Person (fiktiv)</dd><dt>E-Mail</dt><dd>beispiel@example.invalid</dd><dt>Telefon</dt><dd>0000 0000000</dd></dl>';
    else box = '<div class="hinweisbox warn">Die Person hat keine Kontaktdaten freigegeben. Es werden keine Kontaktdaten übermittelt.</div>';
    $('kontakt-box').innerHTML = box;
    var fertig = (c.st === 'angenommen' || c.st === 'abgelehnt' || c.st === 'zurueckgezogen');
    $('btn-annehmen').disabled = !(k === 'erteilt') || fertig;
    $('btn-ablehnen').disabled = fertig;
  }
  function renderStatus() {
    var rows = CASES.filter(function (c) { return c.st === 'uebernommen' || c.st === 'angenommen' || c.st === 'abgelehnt' || (c.mein && c.st === 'zurueckgezogen' && S.log.some(function (l) { return l.id === c.id && l.title.indexOf('übernommen') > -1; })); });
    $('tab-meine').innerHTML = rows.length ? rows.map(function (c) {
      var aktion = c.st === 'abgelehnt' ? '' : '<button type="button" class="btn btn--klein btn--sek" data-open="' + c.id + '">Öffnen</button> <button type="button" class="btn btn--klein" data-go="ka-akte">Fallakte</button>';
      return '<tr><td class="id">' + c.id + '</td><td>' + esc(c.anb) + '</td><td>' + esc(c.land) + '</td><td>' + badge(c.st) + '</td><td>' + aktion + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="klein">Noch kein Fall übernommen. In Schritt 2 einen Fall übernehmen.</td></tr>';
    timeline($('k-zeit'), S.sel, 'kanzlei');
  }
  function renderSpieler() {
    var c = cs('GMR-1042'), b = $('sp-badge'), t = $('sp-statustext');
    var m = { offen: ['info', 'Dein Fall ist angelegt und für Partnerkanzleien pseudonymisiert sichtbar. Sie sehen keinen Namen und keine Belege.'],
      uebernommen: ['info', 'Eine Partnerkanzlei hat deinen Fall übernommen und prüft ihn.'], angenommen: ['ok', 'Die Kanzlei hat das Mandat angenommen. Alles Weitere besprichst du direkt mit ihr.'],
      abgelehnt: ['warn', 'Die Kanzlei hat nicht übernommen. Dein Fall ist wieder offen und für andere Partnerkanzleien sichtbar.'], zurueckgezogen: ['grau', 'Du hast deinen Fall zurückgezogen. Er ist aus der Kanzlei-Liste entfernt.'], andere: ['info', '']}[c.st];
    var lbl = { offen: 'offen', uebernommen: 'von Kanzlei übernommen', angenommen: 'Mandat angenommen', abgelehnt: 'wieder offen', zurueckgezogen: 'zurückgezogen' }[c.st];
    if (!S.created) { m = ['grau', 'Noch kein Fall angelegt. Gehe in der Demo zuerst durch die Schritte 1 und 2 (Einwilligung, Fragen).']; lbl = 'kein Fall'; }
    b.className = 'badge ' + m[0]; b.textContent = lbl; t.textContent = m[1];
    $('sp-anfrage').hidden = !(S.k['GMR-1042'] === 'angefragt' && c.st === 'uebernommen');
    $('btn-zurueck').disabled = !S.created || c.st === 'zurueckgezogen';
    timeline($('sp-zeit'), 'GMR-1042', 'spieler');
  }
  function renderAdminFelder() { document.querySelectorAll('[data-feld]').forEach(function (e) { e.checked = !!S.fields[e.getAttribute('data-feld')]; }); }

  /* ---------- Navigation ---------- */
  function show(id) {
    if (!SCREENS[id]) id = 'start';
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('aktiv', s.id === 's-' + id); });
    var sc = SCREENS[id];
    document.querySelectorAll('[data-bereich]').forEach(function (b) { b.setAttribute('aria-current', b.getAttribute('data-bereich') === sc.b ? 'true' : 'false'); });
    var st = $('stepper'); st.hidden = !sc.step;
    st.querySelectorAll('li').forEach(function (li) { var n = +li.getAttribute('data-schritt'); li.classList.toggle('aktiv', n === sc.step); li.classList.toggle('fertig', sc.step && n < sc.step); });
    document.querySelectorAll('.tabrahmen').forEach(function (e) { e.scrollLeft = 0; });
    if (id === 'ka-liste') renderListe(); if (id === 'ka-fall') renderFall(); if (id === 'ka-daten') renderDaten();
    if (id === 'ka-status') renderStatus(); if (id === 'sp-fall') renderSpieler(); if (id === 'admin') renderAdminFelder();
    document.title = 'Demo für Kanzleien · GetMyRight (Beispieldaten)';
  }
  function go(id) { if (location.hash === '#' + id) show(id); else location.hash = id; window.scrollTo(0, 0); }

  /* ---------- Modal ---------- */
  var pending = null;
  function ask(titel, text, okLabel, fn) { $('m-titel').textContent = titel; $('m-text').textContent = text; $('m-ok').textContent = okLabel; pending = fn; $('modal').classList.add('offen'); $('m-ok').focus(); }
  function closeModal() { $('modal').classList.remove('offen'); pending = null; }

  /* ---------- Aktionen ---------- */
  var ACT = {
    'fall-anlegen': function () { if (!S.created) { S.created = true; log('GMR-1042', 'both', 'Fall angelegt (pseudonymisiert, Fall-ID GMR-1042)'); } go('sp-fall'); },
    'login-1': function () { hide('login-1', true); hide('login-2', false); },
    'login-2': function () { go('ka-liste'); },
    'uebernehmen': function () {
      var c = cs(S.sel); if (c.st !== 'offen') return;
      c.st = 'uebernommen'; log(c.id, 'both', 'Von einer Partnerkanzlei übernommen', ''); go('ka-daten');
    },
    'kontakt-anfragen': function () { S.k[S.sel] = 'angefragt'; log(S.sel, 'both', 'Kontaktfreigabe angefragt (separate Einwilligung nötig)', 'warn'); renderDaten(); },
    'kontakt-ja': function () { S.k[S.sel] = 'erteilt'; log(S.sel, 'both', 'Person hat Kontaktdaten gesondert freigegeben', 'ok'); renderDaten(); renderSpieler(); },
    'kontakt-nein': function () { S.k[S.sel] = 'verweigert'; log(S.sel, 'both', 'Person hat Kontaktdaten nicht freigegeben', 'err'); renderDaten(); renderSpieler(); },
    'annehmen': function () { var c = cs(S.sel); c.st = 'angenommen'; log(c.id, 'both', 'Mandat von der Kanzlei angenommen', 'ok'); go('ka-status'); },
    'ablehnen-frage': function () {
      ask('Fall ablehnen?', 'Ablehnen erfordert keine Begründung. Der Fall geht zurück in den Pool und ist wieder für andere Kanzleien sichtbar. Für Ihre Kanzlei bleibt er ausgeschlossen.', 'Ablehnen', function () {
        var c = cs(S.sel); c.st = 'abgelehnt'; S.k[c.id] = 'none'; log(c.id, 'both', 'Von der Kanzlei abgelehnt – Fall zurück im Pool', 'err'); go('ka-status'); });
    },
    'zurueckziehen-frage': function () {
      ask('Fall zurückziehen?', 'Dein Fall wird aus der Liste der Kanzleien entfernt. Du kannst ihn jederzeit zurückziehen.', 'Fall zurückziehen', function () {
        var c = cs('GMR-1042'); c.st = 'zurueckgezogen'; log(c.id, 'both', 'Fall von der Person zurückgezogen', 'err'); renderSpieler(); });
    },
    'reset': function () { reset(); go('start'); }
  };


  var BELEG = {
    konto: { titel: 'Kontoauszug_Beispiel_2021.pdf', html: '<p class="klein">Vorschau · Beispieldaten · kein echter Beleg</p><div class="beleg-vorschau"><div class="blatt"><p><strong>Beispiel-Bank</strong><br>Kontoauszug (Auszug, geschwärzt)</p><p class="klein">Zeitraum 2021 · Zahlungen an „Beispiel-Casino A“ sind markiert. Private Buchungen sind in der echten Datei vom Spieler geschwärzt.</p><p class="klein" style="margin:0">In der späteren Software öffnet sich hier die Originaldatei über einen kurzlebigen, sicheren Link.</p></div></div>' },
    verlauf: { titel: 'Spielverlauf_Beispiel.csv', html: '<p class="klein">Vorschau · Beispieldaten · kein echter Beleg und keine Beträge</p><div class="beleg-vorschau"><table><thead><tr><th>Datum</th><th>Vorgang</th><th>Hinweis</th></tr></thead><tbody><tr><td>12.03.2021</td><td>Einzahlung</td><td>Beispielzeile, ohne Betrag</td></tr><tr><td>12.03.2021</td><td>Spielvorgang</td><td>Beispielzeile, ohne Betrag</td></tr><tr><td>18.06.2021</td><td>Auszahlung</td><td>Beispielzeile, ohne Betrag</td></tr></tbody></table></div>' },
    oasis: { titel: 'OASIS-Auskunft_Beispiel.pdf', html: '<p class="klein">Vorschau · Beispieldaten · kein echter Beleg</p><div class="beleg-vorschau"><div class="blatt"><p><strong>OASIS-Selbstauskunft (Beispiel)</strong></p><p>Status laut Beispiel-Angabe: Sperre im abgefragten Zeitraum vorhanden.</p><p class="klein" style="margin:0">Die echte Auskunft kommt von der zuständigen Stelle. Hier ist nur die Demo-Vorschau zu sehen.</p></div></div>' },
    bild: { titel: 'Screenshot_Beispiel.png', html: '<p class="klein">Vorschau · Beispieldaten · kein echtes Bild</p><div class="beleg-vorschau"><div class="blatt" style="min-height:10rem;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--tinte-2)">Platzhalter für einen Screenshot aus dem Kundenkonto von Beispiel-Casino A.</div></div>' }
  };
  function showBeleg(key) {
    var b = BELEG[key]; if (!b) return;
    $('b-titel').textContent = b.titel;
    $('b-body').innerHTML = b.html;
    $('beleg-modal').classList.add('offen');
  }
  function demoDownload(name) {
    var text = 'GetMyRight-Demo – Beispieldaten, kein echter Beleg.\nDatei: ' + name + '\nDiese Datei ersetzt in der Vorschau den späteren sicheren Download.';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    a.download = name;
    a.click();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go],[data-act],[data-open],[data-beleg],[data-dl]'); if (!t) return;
    if (t.hasAttribute('data-beleg')) { showBeleg(t.getAttribute('data-beleg')); return; }
    if (t.hasAttribute('data-dl')) { demoDownload(t.getAttribute('data-dl')); return; }
    if (t.hasAttribute('data-act')) { var a = ACT[t.getAttribute('data-act')]; if (a) a(); return; }
    if (t.hasAttribute('data-open')) {
      S.sel = t.getAttribute('data-open'); var c = cs(S.sel);
      go(c.st === 'offen' ? 'ka-fall' : 'ka-daten'); return;
    }
    if (t.hasAttribute('data-go')) { e.preventDefault(); go(t.getAttribute('data-go')); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'chk-einw') { $('btn-einw').disabled = !e.target.checked; $('einw-hinweis').textContent = e.target.checked ? 'Danke – deine Einwilligung kannst du jederzeit widerrufen.' : 'Ohne Einwilligung geht es nicht weiter.'; }
    var f = e.target.getAttribute && e.target.getAttribute('data-feld'); if (f) S.fields[f] = e.target.checked;
  });
  $('m-ok').addEventListener('click', function () { var f = pending; closeModal(); if (f) f(); });
  $('m-abbruch').addEventListener('click', closeModal);
  function closeBeleg() { var m = $('beleg-modal'); if (m) m.classList.remove('offen'); }
  var bz = $('b-zu'); if (bz) bz.addEventListener('click', closeBeleg);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeModal(); closeBeleg(); } });
  window.addEventListener('hashchange', function () { show(location.hash.slice(1)); });

  reset(); show(location.hash.slice(1));
  window.GMRDemo = { go: go, S: function () { return S; } };
})();
