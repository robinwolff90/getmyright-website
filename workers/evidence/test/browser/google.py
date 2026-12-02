"""Browser-Test "Mit Google anmelden" (Handy + Desktop), gegen den lokalen Mock (test/e2e-google-server.mjs).
Start:  node test/e2e-google-server.mjs &   dann   python test/browser/google.py
Prüft: (1) Button auf den Login-Seiten, solange das Backend leer ist nur mit "Noch nicht freigeschaltet" und deaktiviert,
(2) Seiten bleiben noindex, kein Aufruf bei Google ohne Klick, (3) kompletter Ablauf Spieler und Kanzlei (Kanzlei weiter mit Pflicht-TOTP)."""
import re, time, hmac, hashlib, struct, base64, sys, urllib.request
from playwright.sync_api import sync_playwright, expect
AKTIV, LEER, MOCK = 'http://127.0.0.1:8080', 'http://127.0.0.2:8081', 'http://127.0.0.1:18791'
fails = 0
SECRET = [None, 0]  # TOTP-Geheimnis der Test-Kanzlei, Zähler-Versatz (ein Code gilt nur einmal)
def ok(c, t):
    global fails
    print(('OK   ' if c else 'FAIL ') + t)
    if not c: fails += 1
def mock(email, verified=True): urllib.request.urlopen(f'{MOCK}/_set?email={email}&verified={1 if verified else 0}').read()
def oeffne_login(pg):
    det = pg.locator('[data-login-bereich] details')
    if not det.evaluate('e => e.open'):
        pg.locator('[data-login-bereich] summary').click()

def google_login(pg):
    oeffne_login(pg)
    pg.check('#l-einwilligung')
    pg.click('[data-google-login]')

def totp(secret, offset=0):
    s = secret.replace(' ', ''); key = base64.b32decode(s + '=' * (-len(s) % 8)); ctr = int(time.time() // 30) + offset
    h = hmac.new(key, struct.pack('>Q', ctr), hashlib.sha1).digest(); o = h[19] & 15
    return '%06d' % ((struct.unpack('>I', h[o:o+4])[0] & 0x7fffffff) % 1000000)

with sync_playwright() as p:
    b = p.chromium.launch()
    for name, opts in [('handy', p.devices['iPhone 13']), ('desktop', {'viewport': {'width': 1280, 'height': 900}})]:
        # ---------- 1) Backend leer: Button sichtbar, aber "Noch nicht freigeschaltet" ----------
        ctx = b.new_context(**opts); pg = ctx.new_page(); anfragen = []; fehler = []
        pg.on('request', lambda r: anfragen.append(r.url)); pg.on('pageerror', lambda e: fehler.append(str(e)))
        pg.goto(LEER + '/spieler/fall.html')
        ok(pg.locator('[data-fall-inaktiv]').is_visible() and 'Noch nicht freigeschaltet' in pg.inner_text('[data-fall-inaktiv]'), f'[{name}] Spieler: "Noch nicht freigeschaltet" sichtbar')
        pg.locator('[data-login-bereich] summary').click()
        btn = pg.locator('[data-google-login]')
        ok(btn.is_visible() and btn.inner_text().strip() == 'Mit Google fortfahren', f'[{name}] Spieler-Login: Button "Mit Google fortfahren" sichtbar')
        ok(btn.is_disabled(), f'[{name}] Spieler-Login: Button deaktiviert, solange Backend leer')
        ok(pg.locator('#l-einwilligung').count() == 1, f'[{name}] Spieler-Login: Einwilligungs-Checkbox vor dem Button')
        ok(pg.locator('[data-google-bestaetigen]').count() == 1 and pg.locator('[data-google-bestaetigen]').is_disabled() and 'Mit Google fortfahren' in pg.locator('[data-google-bestaetigen]').inner_text(), f'[{name}] Schritt 4: Google-Button vorhanden und deaktiviert')
        box = pg.locator('[data-login-bereich] .google-block')
        ok('legen wir ein Konto' in box.inner_text() and '7 Tagen' in box.inner_text() and ' Sie ' not in box.inner_text(), f'[{name}] Spielertext: Kontoanlage, 7 Tage, Du-Form')
        stil = btn.evaluate('e=>{const s=getComputedStyle(e);return [s.borderTopColor,s.borderTopLeftRadius,s.fontSize,s.fontWeight]}')
        ok(stil[1] == '4px' and stil[2] == '14px' and stil[3] in ('500', '600'), f'[{name}] Google-Standardstil (Radius 4 px, 14 px): {stil}')
        ok(btn.locator('svg path').count() == 4, f'[{name}] farbiges Google-"G" (4 Pfade)')
        ok(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), f'[{name}] Spieler: kein seitliches Scrollen')
        ok('noindex' in pg.locator('meta[name=robots]').get_attribute('content'), f'[{name}] Spieler-Seite noindex')
        pg.screenshot(path=f'google-leer-spieler-{name}.png', full_page=True)
        pg.goto(LEER + '/kanzlei/faelle.html')
        kb = pg.locator('[data-kf-google]')
        ok(pg.locator('[data-kf-inaktiv]').is_visible() and 'Noch nicht freigeschaltet' in pg.inner_text('[data-kf-inaktiv]'), f'[{name}] Kanzlei: "Noch nicht freigeschaltet" sichtbar')
        ok(kb.is_visible() and kb.inner_text().strip() == 'Mit Google anmelden' and kb.is_disabled(), f'[{name}] Kanzlei: Button sichtbar und deaktiviert')
        ok('Authenticator-App bleibt für Kanzleien Pflicht' in pg.inner_text('[data-kf-schritt=email]'), f'[{name}] Kanzlei: Hinweis, dass 2FA Pflicht bleibt')
        ok('noindex' in pg.locator('meta[name=robots]').get_attribute('content'), f'[{name}] Kanzlei-Seite noindex')
        pg.screenshot(path=f'google-leer-kanzlei-{name}.png', full_page=True)
        ok(not any('google' in u and 'localhost' not in u and '127.0.0' not in u for u in anfragen), f'[{name}] ohne Klick keine Verbindung zu Google')
        ok(not fehler, f'[{name}] keine JS-Fehler ({fehler})')
        ctx.close()

        # ---------- 2) Backend aktiv (lokal, Mock-Google): Spieler ----------
        ctx = b.new_context(**opts); pg = ctx.new_page(); fehler = []
        pg.on('pageerror', lambda e: fehler.append(str(e)))
        mock(f'{name}-spieler@example.de')
        pg.goto(AKTIV + '/spieler/fall.html')
        ok(not pg.locator('[data-fall-inaktiv]').is_visible(), f'[{name}] aktiv: kein "Noch nicht freigeschaltet"')
        pg.fill('#f-anbieter', 'Beispiel-Casino'); pg.select_option('#f-spielart', 'online-casino'); pg.select_option('#f-von', '2019'); pg.select_option('#f-bis', '2022')
        pg.select_option('#f-verlust', '10000-25000'); pg.select_option('#f-land', 'NW'); pg.click('[data-weiter="1"]')
        pg.check('#f-einwilligung'); pg.click('[data-weiter="2"]'); pg.wait_for_selector('[data-schritt="3"]:not([hidden])')
        pg.click('[data-weiter="3"]'); pg.wait_for_selector('[data-schritt="4"]:not([hidden])')
        pg.click('[data-google-bestaetigen]')
        pg.wait_for_selector('[data-schritt="5"]:not([hidden])', timeout=30000)
        ok('Ihr Fall ist eingereicht' in pg.inner_text('[data-status-text]'), f'[{name}] Spieler: Fall per Google bestätigt, Status "eingereicht"')
        ok('#' not in pg.url and 'ticket' not in pg.url, f'[{name}] Ticket nicht in der Adresszeile ({pg.url})')
        ok('sitzung' in pg.evaluate('localStorage.getItem("gmr-fall")'), f'[{name}] Sitzung gespeichert')
        pg.click('[data-abmelden]'); pg.wait_for_selector('[data-schritt="1"]:not([hidden])')
        oeffne_login(pg)
        pg.click('[data-google-login]')
        ok('Einwilligung' in pg.inner_text('[data-login-status]'), f'[{name}] ohne Einwilligung startet Google-Login nicht')
        google_login(pg)
        pg.wait_for_selector('[data-schritt="5"]:not([hidden])', timeout=30000)
        ok('Ihr Fall ist eingereicht' in pg.inner_text('[data-status-text]'), f'[{name}] Spieler: späterer Google-Login zeigt denselben Fall')
        pg.screenshot(path=f'google-spieler-fertig-{name}.png', full_page=True)
        # Unbestätigte Google-Adresse → verständliche Fehlermeldung, nicht angemeldet
        pg.click('[data-abmelden]'); pg.wait_for_selector('[data-schritt="1"]:not([hidden])'); mock(f'{name}-spieler@example.de', False)
        google_login(pg)
        expect(pg.locator('[data-fall-fehler]')).to_contain_text('nicht bestätigt', timeout=30000)
        ok(pg.locator('[data-schritt="5"]').is_hidden(), f'[{name}] unbestätigte Google-Adresse: Fehlermeldung, kein Login')
        # Neue Google-Adresse: Konto + Entwurf, fünf Fragen, dann Fall eingereicht
        mock(f'{name}-neu@example.de')
        google_login(pg)
        pg.wait_for_selector('[data-fall-hinweis]:not([hidden])', timeout=30000)
        ok('Dein Konto ist angelegt' in pg.inner_text('[data-fall-hinweis]') and pg.locator('[data-schritt="1"]:not([hidden])').count() == 1, f'[{name}] neue Google-Adresse: Konto angelegt, fünf Fragen')
        pg.fill('#f-anbieter', 'Beispiel-Casino'); pg.select_option('#f-spielart', 'online-casino'); pg.select_option('#f-von', '2019'); pg.select_option('#f-bis', '2022')
        pg.select_option('#f-verlust', '10000-25000'); pg.select_option('#f-land', 'NW'); pg.click('[data-weiter="1"]')
        pg.wait_for_selector('[data-schritt="5"]:not([hidden])', timeout=30000)
        ok('Ihr Fall ist eingereicht' in pg.inner_text('[data-status-text]'), f'[{name}] nach den Fragen ist der neue Fall eingereicht (E-Mail schon bestätigt)')
        ok(not fehler, f'[{name}] keine JS-Fehler ({fehler})')
        ctx.close()

        # ---------- 3) Kanzlei: Google ersetzt nur den Mail-Code, TOTP bleibt Pflicht ----------
        ctx = b.new_context(**opts); pg = ctx.new_page(); fehler = []
        pg.on('pageerror', lambda e: fehler.append(str(e)))
        mock('alpha@example.de')
        pg.goto(AKTIV + '/kanzlei/faelle.html'); pg.click('[data-kf-google]')
        pg.wait_for_selector('[data-kf-schritt="totp"]:not([hidden])', timeout=30000)
        ok(pg.locator('[data-kf-app]').is_hidden(), f'[{name}] Kanzlei: nach Google noch NICHT angemeldet, Authenticator-Code gefragt')
        if SECRET[0] is None:  # erste Anmeldung der Kanzlei: Authenticator-App einrichten (Pflicht)
            ok(pg.locator('[data-kf-einrichten]').is_visible() and 'Pflicht' in pg.inner_text('[data-kf-einrichten]'), f'[{name}] Kanzlei: erste Anmeldung verlangt die Einrichtung der Authenticator-App')
            SECRET[0] = pg.inner_text('[data-kf-secret]')
        else:
            ok(pg.locator('[data-kf-einrichten]').is_hidden(), f'[{name}] Kanzlei: Folge-Anmeldung fragt nur den Authenticator-Code ab')
        secret = SECRET[0]
        ok('#' not in pg.url, f'[{name}] Ticket nicht in der Adresszeile')
        pg.fill('#kf-totp', '000000'); pg.click('[data-kf-totp]')
        pg.wait_for_selector('[data-kf-fehler]:not([hidden])'); ok(pg.locator('[data-kf-app]').is_hidden(), f'[{name}] Kanzlei: falscher TOTP-Code lässt nicht herein')
        pg.fill('#kf-totp', totp(secret, SECRET[1])); SECRET[1] += 1; pg.click('[data-kf-totp]')
        pg.wait_for_selector('[data-kf-app]:not([hidden])', timeout=30000)
        ok('Kanzlei Alpha' in pg.inner_text('[data-kf-name]'), f'[{name}] Kanzlei: mit Google + TOTP angemeldet ({pg.inner_text("[data-kf-name]")})')
        pg.screenshot(path=f'google-kanzlei-fertig-{name}.png', full_page=True)
        mock('fremd@example.de')
        pg.click('[data-kf-abmelden]'); pg.click('[data-kf-google]')
        expect(pg.locator('[data-kf-fehler]')).to_contain_text('Berechtigung', timeout=30000)
        ok(pg.locator('[data-kf-app]').is_hidden(), f'[{name}] Kanzlei: unbekannte Google-Adresse kommt nicht herein')
        ok(not fehler, f'[{name}] keine JS-Fehler ({fehler})')
        ctx.close()
    b.close()
print('\nFEHLER:', fails); sys.exit(1 if fails else 0)
