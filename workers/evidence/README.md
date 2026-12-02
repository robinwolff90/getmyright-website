# Beleg-Worker (Phase 1) – `gmr-evidence`

**Status: nur Code auf dem Feature-Branch `upload-phase1`. Nichts ist deployt, kein Bucket und keine Datenbank angelegt.**

Sichere Beweis-Uploads für getmyright.de nach Robins Entscheidungen vom 27.11.2026:

- Kein Ende-zu-Ende im Dezember (Claim-Modell: beim Upload steht noch keine Kanzlei fest).
- Cloudflare Worker + R2 (Zuständigkeit **EU**) + D1 (Zuständigkeit **EU**).
- Verschlüsselung auf dem Server mit selbst verwaltetem Schlüssel: pro Datei ein eigener AES-256-GCM-Schlüssel,
  gewickelt mit `MASTER_KEY` (Umschlag-Verschlüsselung). In R2 liegt nur Chiffrat. E-Mail, Dateiname und
  TOTP-Secret liegen in D1 ebenfalls nur verschlüsselt.
- Fall zuerst, Konto später: fünf Fragen → Einwilligung → Belege-Checkliste → E-Mail am Ende.
- Login per 6-stelligem Code **und** Magic-Link (Link funktioniert auch im Browser der Mail-App).
- Zusätzlich **„Mit Google anmelden“** (OpenID Connect, Code-Flow + PKCE, nur Scope `openid email`), siehe Abschnitt unten. Aus, solange keine Google-Secrets gesetzt sind.
- Kanzleien: E-Mail-Code (oder Google) + **Pflicht-TOTP**, „Gerät 30 Tage merken“ (widerrufbares Geräte-Token).
- Claim: genau eine Kanzlei übernimmt (atomar), erst danach sieht sie Belege. Andere Kanzleien nie.
- Kurzlebige, signierte Links (5 Min., an Kanzlei + Sitzung gebunden, Abmelden macht sie ungültig);
  das Frontend erneuert sie im Hintergrund alle 4 Minuten.
- Nur PDF/JPEG/PNG (Prüfung der Dateisignatur), max. 10 MB. HEIC→JPEG und Verkleinern passieren im Browser
  (`/js/gmr-beleg-bild.js`).
- Turnstile (Widget im Modus „interaction-only“/unsichtbar), Rate-Limits, Audit-Log ohne Inhalte.
- Cron: unbestätigte Entwürfe nach 7 Tagen samt Dateien löschen.

## Frontend

| Seite | Zweck |
|---|---|
| `/spieler/fall.html` | Spieler: Fall anlegen, Belege hochladen, E-Mail bestätigen, Status |
| `/kanzlei/faelle.html` | Kanzlei: Login mit 2FA, offene Fälle, Übernehmen, Belege ansehen/herunterladen |

Beide Seiten sind `noindex` und zeigen „Noch nicht freigeschaltet“, solange `evidenceEndpoint` in
`/js/gmr-config.js` leer ist. Sie sind nirgends verlinkt.

## Lokal testen (nichts geht an Cloudflare)

```bash
cd workers/evidence
npm install
npm test                       # Unit- + Integrationstests (wrangler dev lokal, Miniflare-R2/D1)
node test/e2e-server.mjs       # Worker :8787 + Seite :8080, dann im Browser http://127.0.0.1:8080/spieler/fall.html
# Browser-Test (Playwright, Python): cd test/browser && python make_files.py && python e2e.py
# Google-Anmeldung im Browser (Mock-Google, kein echtes Google):
#   node test/e2e-google-server.mjs &      # Mock-Google :18791, Worker :8787, Seite :8080 (aktiv) und 127.0.0.2:8081 (Backend leer)
#   python test/browser/google.py
```

Lokal werden Codes in der Browser-Konsole bzw. im Worker-Log ausgegeben (`MAIL_MODE=log`, `DEV_EXPOSE_CODES=1`).
Diese Schalter wirken nur bei Aufrufen über `localhost`/`127.0.0.1`.

## Mit Google anmelden (vorbereitet, nicht aktiv)

**Status: Code und Tests fertig, aber kein OAuth-Client angelegt, keine Secrets gesetzt, nichts deployt.** Ohne `GOOGLE_CLIENT_ID`
und `GOOGLE_CLIENT_SECRET` antwortet der Worker mit `503 google_nicht_eingerichtet`; auf den Seiten bleibt der Button
deaktiviert, solange `evidenceEndpoint` in `/js/gmr-config.js` leer ist („Noch nicht freigeschaltet“).

### Ablauf (Authorization-Code-Flow mit PKCE, serverseitig)

1. Browser → `POST /api/auth/google/start` `{ zweck, bindung, turnstile, einwilligung? }`. `zweck` = `spieler_login` | `spieler_bestaetigen` | `kanzlei_login`.
   Bei `spieler_login` sind Einwilligung (gleiche Checkbox wie beim Fall-Anlegen) und Turnstile Pflicht, weil dabei ein neues Konto entstehen kann.
   `bindung` ist ein zufälliger Wert, der nur im Browser (`sessionStorage`) bleibt. Der Worker legt `state`, `nonce` und den PKCE-Verifier
   verschlüsselt in D1 ab (10 Minuten, einmalig) und antwortet mit der Google-URL (`scope=openid email`, `code_challenge_method=S256`, `prompt=select_account`).
2. Google → `GET /api/auth/google/callback?code&state`: `state` wird geprüft und sofort gelöscht, der Code wird serverseitig mit Client-Secret und
   PKCE-Verifier gegen ein ID-Token getauscht. Geprüft werden: **Signatur (RS256) über die Google-JWKS** (kid, kein `none`/HS256), `iss`, `aud`,
   `exp`/`iat`, `nonce` und **`email_verified = true`**. Danach entsteht ein Einmal-Ticket (2 Minuten) und der Browser wird auf die Seite zurückgeleitet
   (`#z=google&ticket=…`; Fehler als `#z=google&fehler=…`). Das ID-Token wird verworfen, von Google wird nur die E-Mail genutzt (keine Namen, kein `profile`).
3. Browser → `POST /api/auth/google/abschluss` `{ ticket, bindung, geraet? }`. Erst hier entsteht die Sitzung. Ohne die `bindung` des Browsers ist ein Ticket nutzlos
   (Schutz vor untergeschobenen Anmeldungen / Login-CSRF). Ticket und `state` gelten genau einmal.

### Konten und Rollen

- **Konto = verifizierte E-Mail.** Spieler-Sitzungen laufen wie beim Magic-Link über `e:<HMAC der E-Mail>`: Ein bestehendes Konto mit gleicher E-Mail wird
  automatisch verknüpft, es entsteht kein Doppelkonto.
- **Spieler:** Google-Login reicht. Zweck `spieler_login` **legt bei unbekannter, von Google bestätigter E-Mail ein neues Konto an** (Fall-Entwurf ohne die fünf Fragen,
  E-Mail bereits bestätigt, Status `entwurf`). Der Spieler landet in seinem Fall und trägt die Fragen nach (`POST /api/spieler/fall/:id/antworten`); erst dann wird der Fall `offen`.
  Entwürfe ohne fertige Angaben löscht der Cron nach 7 Tagen (wie beim Anlegen per E-Mail-Code). Zweck `spieler_bestaetigen` ersetzt am Ende eines schon angelegten Falls den E-Mail-Code.
- **Kanzleien:** keine Selbstregistrierung per Google. Google ersetzt nur den E-Mail-Code bestehender, freigeschalteter Kanzleien. Danach folgt wie bisher die **Pflicht-2FA**
  (TOTP-Einrichtung bzw. TOTP-Code; ein gültiges „Gerät 30 Tage merken“-Token überspringt wie bisher nur den TOTP-Schritt). Unbekannte Kanzlei-Adressen kommen nicht herein.
- **Audit-Log:** `login_google` (Spieler: Fall-ID, Kanzlei: Kanzlei-ID, nie die E-Mail).
- **Rate-Limit:** `RL_AUTH` wie beim Magic-Link (Start, Rückleitung, Abschluss). Turnstile (unsichtbar) beim Start der Login-Zwecke.
- Google-Adressen für Tests (`GOOGLE_AUTH_URL`, `GOOGLE_TOKEN_URL`, `GOOGLE_JWKS_URL`) werden nur bei Aufrufen über `localhost`/`127.0.0.1` beachtet.

Bekannte Grenzen: Die Verknüpfung läuft über die E-Mail-Adresse (Googles `sub` wird bewusst nicht gespeichert, Datensparsamkeit). Gmail-Schreibweisen mit/ohne Punkt
gelten als verschiedene Adressen. Ändert jemand die Primär-E-Mail seines Google-Kontos, gilt die neue Adresse als neues Konto.
Die Seiten `spieler/login.html` und `kanzlei/login.html` sind ältere Browser-Vorschauen mit eigenem (inaktivem) Google-Button; der neue Ablauf liegt auf
`spieler/fall.html` und `kanzlei/faelle.html`. Sobald die Vorschau-Login-Seiten ersetzt werden, sollten sie auf diese Seiten verweisen.

### Später: OAuth-Client in der Google Cloud Console anlegen (nur mit Robins Freigabe und seinem Google-Login)

Nichts davon ist bisher passiert. Reihenfolge, damit es später schnell geht (Google ändert Menünamen gelegentlich; Bereich heißt aktuell „Google Auth Platform“):

0. **Vorher klären:** Datenschutzerklärung aktualisieren und anwaltlich prüfen lassen (Entwurf: `workers/evidence/docs/datenschutz-google-login-entwurf.md` (liegt im von GitHub Pages ausgeschlossenen Ordner `workers/`, wird also nicht veröffentlicht)). Die Zustimmungsseite von Google verlangt
   einen Link auf die Datenschutzerklärung; der bisherige Abschnitt „Zweck 6: Optionaler Google-Login“ beschreibt noch das alte Verfahren (Name, Google Identity Services) und muss ersetzt werden.
1. **Adresse des Workers festlegen.** Empfohlen: eigene Domain, z. B. `https://api.getmyright.de` (Cloudflare Custom Domain am Worker, kostenlos; DNS liegt bei Cloudflare).
   Vorteil: Google akzeptiert `getmyright.de` als autorisierte Domain und Nutzer sehen die eigene Domain. `*.workers.dev` kann bei der Veröffentlichung der App von Google beanstandet werden
   (workers.dev steht auf der Public-Suffix-Liste) – bei Anlage prüfen. Bei einer eigenen Domain die `connect-src`/`img-src`-Einträge in der CSP von `spieler/fall.html` und `kanzlei/faelle.html` ergänzen.
2. **Projekt anlegen:** <https://console.cloud.google.com/> → neues Projekt „GetMyRight“ (kostenlos, keine Abrechnung nötig).
3. **Branding / OAuth-Zustimmungsbildschirm** (Google Auth Platform → Branding):
   App-Name `GetMyRight`, Support-E-Mail `info@getmyright.de`, Link zur App-Startseite `https://getmyright.de`, Link zur Datenschutzerklärung `https://getmyright.de/datenschutz.html`,
   Link zu den Nutzungsbedingungen `https://getmyright.de/agb.html`, **Autorisierte Domain:** `getmyright.de`, Entwickler-Kontakt-E-Mail `info@getmyright.de`.
   Kein Logo hochladen (ein eigenes Logo löst eine zusätzliche Markenprüfung bei Google aus; kann später ergänzt werden).
4. **Zielgruppe:** Nutzertyp **Extern** (Spieler und Kanzleien haben beliebige Google-Konten).
5. **Datenzugriff (Scopes):** nur `openid` und `.../auth/userinfo.email` (nicht sensibel, keine Google-Sicherheitsprüfung). **Kein** `profile`, keine weiteren Bereiche.
6. **Client anlegen:** Clients → Client erstellen → Anwendungstyp **Webanwendung**, Name `GetMyRight Anmeldung`.
   **Autorisierte Weiterleitungs-URI:** exakt `https://<Worker-Adresse>/api/auth/google/callback` (z. B. `https://api.getmyright.de/api/auth/google/callback`; gleiche Schreibweise wie `GOOGLE_REDIRECT_URI`).
   „Autorisierte JavaScript-Quellen“ bleiben leer (der Browser spricht nie direkt mit Google-Skripten). Client-ID und Client-Secret erscheinen einmalig – **nicht in den Chat und nicht ins Repo**, direkt in Schritt 7.
7. **Secrets im Worker setzen** (nie im Code): `npx wrangler secret put GOOGLE_CLIENT_ID`, `npx wrangler secret put GOOGLE_CLIENT_SECRET`;
   in `wrangler.toml` `GOOGLE_REDIRECT_URI` auf dieselbe Weiterleitungs-URI setzen. Danach `npx wrangler deploy` (erst nach der Gesamtfreigabe aus „Live-Gang“).
8. **Veröffentlichungsstatus:** Zuerst „Testing“ lassen und mit Robins Konto als Testnutzer prüfen (Testnutzer werden unter Zielgruppe eingetragen; Warnseite „Nicht überprüfte App“ ist dort normal).
   Danach auf **„In Produktion“ veröffentlichen**. Ohne diesen Schritt können nur eingetragene Testnutzer (max. 100) sich anmelden. Mit ausschließlich nicht sensiblen Scopes ist keine Google-Prüfung nötig.
9. **Abnahme-Test** (mit Robin): Spieler (neuer Fall → am Ende „Mit Google anmelden“ statt E-Mail-Code, später erneut „Mit Google anmelden“), Kanzlei (Google + TOTP), Google-Adresse ohne bestätigte E-Mail, Abbruch bei Google.
10. **Danach:** Datenschutzerklärung veröffentlichen, Hinweis auf Google in Selbstcheck/Hilfe prüfen, Client-Secret im Passwortmanager ablegen und bei Verdacht in der Cloud Console rotieren (`wrangler secret put` erneut).

## Live-Gang (erst nach Freigabe durch Robin)

1. Datenschutz-Prüfung: Cloudflare als Anbieter akzeptiert? Datenschutzerklärung, AVV, ggf. DSFA.
2. `npx wrangler r2 bucket create gmr-belege --jurisdiction eu`
3. `npx wrangler d1 create gmr-belege --jurisdiction eu` → ID in `wrangler.toml`, dann `npx wrangler d1 execute gmr-belege --remote --file schema.sql`
4. Schlüssel: `node scripts/schluessel-erzeugen.mjs` → `wrangler secret put MASTER_KEY` / `HMAC_KEY`; MASTER_KEY zusätzlich offline sicher verwahren.
5. Turnstile-Widget (unsichtbar) für getmyright.de → `wrangler secret put TURNSTILE_SECRET`, Sitekey in `gmr-config.js`.
6. Brevo-Key nur mit Transaktions-Mail-Recht → `wrangler secret put BREVO_API_KEY`.
7. Kanzleien anlegen: `node scripts/kanzlei-anlegen.mjs "<Name>" <email>` → SQL mit `wrangler d1 execute --remote`.
8. Optional „Mit Google anmelden“: Schritte im Abschnitt oben (OAuth-Client mit Robins Login anlegen, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` per `wrangler secret put`, `GOOGLE_REDIRECT_URI` setzen).
9. `npx wrangler deploy`, dann `evidenceEndpoint` in `gmr-config.js` eintragen und Feature-Branch nach Review mergen.

Hinweis Free-Plan: Workers Free erlaubt 10 ms CPU pro Anfrage. Verschlüsselung großer Dateien kann darüber
liegen; dann wäre Workers Paid (5 US-$/Monat) nötig – nur nach Freigabe.
