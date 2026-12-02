# ENTWURF – Datenschutzerklärung: „Mit Google anmelden“

> **Status: Entwurf, nicht veröffentlicht, nicht rechtlich geprüft.** Dieser Text ist ein Vorschlag von GetMyRight-Technik und muss vor der Veröffentlichung
> von der Rechtsanwältin/dem Rechtsanwalt geprüft und ggf. angepasst werden. Er darf erst auf `datenschutz.html` erscheinen, wenn die Google-Anmeldung
> tatsächlich freigeschaltet wird. Stand des Entwurfs: 02.12.2026.

## 1. Einfügen anstelle des bisherigen Abschnitts „12. Zweck 6: Optionaler Google-Login (OAuth)“

Der bisherige Text beschreibt ein anderes Verfahren (Laden von „Google Identity Services“ im Browser, Übermittlung von Name und Kennung). Das neue Verfahren läuft
serverseitig und fragt nur die E-Mail-Adresse ab. Der Abschnitt muss deshalb ersetzt, nicht ergänzt werden.

---

### Zweck 6: Optionale Anmeldung mit Google („Mit Google anmelden“)

**Worum geht es?** Sie können sich bei GetMyRight statt mit einem Code per E-Mail auch mit Ihrem Google-Konto anmelden oder – als Spielerin oder Spieler – ein neues Konto anlegen. Das ist freiwillig. Alle Funktionen sind
auch ohne Google nutzbar (E-Mail-Code bzw. Link).

**Anbieter:** Die Anmeldung wird von Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland („Google“) bereitgestellt. Google ist für die Verarbeitung auf
seinen eigenen Seiten (Anmeldung bei Google, Kontoauswahl) eigener Verantwortlicher; die Datenschutzerklärung von Google finden Sie unter
<https://policies.google.com/privacy>.

**Ablauf und Daten:**
- Erst wenn Sie auf „Mit Google anmelden“ klicken, werden Sie zu Google weitergeleitet. Vorher stellt Ihr Browser keine Verbindung zu Google her; wir laden keine Google-Skripte auf unseren Seiten.
- Bei Google melden Sie sich selbst an und bestätigen die Weitergabe. Wir fragen ausschließlich die Berechtigungen „OpenID“ und „E-Mail-Adresse“ ab (Scopes `openid email`).
  Wir erhalten von Google Ihre **E-Mail-Adresse**, die Angabe, ob Google diese Adresse als bestätigt führt, und eine technische Kennung Ihres Google-Kontos. **Keinen** Namen, **kein** Profilbild, **kein** Passwort und
  keine Daten aus Ihren Google-Diensten (z. B. Gmail, Kontakte, Kalender).
- Wir akzeptieren nur Adressen, die Google als bestätigt meldet, und prüfen die Echtheit der Antwort von Google technisch (digitale Signatur, Empfänger, Gültigkeit).
- Wir speichern von dieser Anmeldung: Ihre E-Mail-Adresse **verschlüsselt** bzw. als geheimen Prüfwert (zur Zuordnung zu Ihrem Fall/Konto, wie bei der Anmeldung per E-Mail), ein Protokoll-Eintrag
  über den Anmeldezeitpunkt (ohne E-Mail-Adresse, nur mit Fall- bzw. Kanzlei-Kennung) und kurzlebige technische Zwischenwerte (Sicherheitswerte der Anmeldung, höchstens 10 Minuten; Einmal-Ticket, höchstens 2 Minuten).
  Die technische Kennung Ihres Google-Kontos und die Zugangs-Token von Google speichern wir nicht.
- Hat bereits ein Fall oder Konto mit derselben E-Mail-Adresse bestanden, wird die Anmeldung damit verknüpft. Es entsteht kein zweites Konto.
- **Spielerinnen und Spieler ohne bestehendes Konto:** Wenn Sie mit Google fortfahren und zu dieser bestätigten E-Mail-Adresse noch kein Konto besteht, legen wir unmittelbar ein Spielerkonto an (einen Fall-Entwurf). Dafür holen wir vor der Weiterleitung zu Google Ihre Einwilligung ein (dieselbe Einwilligung wie beim Anlegen eines Falls per E-Mail-Code, einschließlich Angaben zum Spielverhalten, Art. 9 Abs. 2 lit. a DSGVO). Die fünf Fragen zu Ihrem Anliegen tragen Sie anschließend in Ihrem Fall nach. Einen angefangenen Entwurf ohne fertige Angaben löschen wir nach 7 Tagen automatisch. Erst mit den vollständigen Angaben wird der Fall für Partnerkanzleien sichtbar.
- **Kanzleien:** Es gibt keine Selbstregistrierung per Google. Die Anmeldung mit Google steht nur bereits freigeschalteten Partnerkanzleien offen und ersetzt nur den E-Mail-Code. Die Zwei-Faktor-Anmeldung (Authenticator-App) bleibt für Kanzleien Pflicht.

**Welche Daten Google erhält:** Beim Anmelden verarbeitet Google Ihre IP-Adresse, Geräte- und Browserdaten sowie die Information, dass Sie sich bei GetMyRight (getmyright.de) anmelden. Google kann dabei
Cookies auf eigenen Seiten setzen und die Anmeldung nach eigenen Bedingungen auswerten. Darauf haben wir keinen Einfluss.

**Rechtsgrundlage:** Die Verarbeitung Ihrer E-Mail-Adresse zur Anmeldung und Kontoführung beruht auf Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung des von Ihnen genutzten Dienstes bzw. vorvertragliche
Maßnahmen). Die Weiterleitung zu Google und die damit verbundene Datenübermittlung an Google beruhen auf Ihrer Einwilligung durch die aktive Auswahl dieser Option (Art. 6 Abs. 1 lit. a DSGVO);
die Einwilligung können Sie jederzeit widerrufen, indem Sie die Option nicht nutzen und in Ihrem Google-Konto unter <https://myaccount.google.com/permissions> den Zugriff von GetMyRight entziehen.
Die Anmeldung per E-Mail-Code bleibt immer möglich.

**Drittlandbezug:** Google kann Daten in die USA und andere Drittländer übermitteln. Google LLC ist nach unserer Kenntnis unter dem EU-US Data Privacy Framework zertifiziert
(Angemessenheitsbeschluss der Europäischen Kommission, Art. 45 DSGVO); daneben setzt Google nach eigenen Angaben EU-Standardvertragsklauseln ein (Art. 46 Abs. 2 lit. c DSGVO).
GetMyRight selbst übermittelt bei dieser Anmeldung keine weiteren Daten an Google als die Weiterleitung und die technischen Anfragen für den Anmeldevorgang
(Austausch des Anmelde-Codes mit Google durch unseren Server in Cloudflare, Standort der Daten bei GetMyRight: EU).

**Speicherdauer:** Zwischenwerte der Anmeldung werden nach Gebrauch, spätestens nach 10 Minuten bzw. 2 Minuten gelöscht. Im Übrigen gelten die Fristen aus „Speicherdauer und Löschfristen“.

**Pflicht zur Bereitstellung:** Die Anmeldung oder Kontoanlage mit Google ist nicht erforderlich. Ohne sie können Sie sich per E-Mail-Code anmelden bzw. einen Fall zuerst anlegen und die E-Mail später bestätigen.

---

## 2. Folgeänderungen an anderen Stellen der Datenschutzerklärung (zur Prüfung)

1. **Abschnitt „Datensicherheit und Zugriffsbeschränkung“ (CSP):** Der Satz „Google-Ursprünge werden erst bei Freischaltung des Google-Logins ergänzt“ entfällt, weil für den neuen Ablauf keine Google-Ursprünge
   in der Content-Security-Policy nötig sind (es wird nur weitergeleitet).
2. **Abschnitt „Lokale Speicherung im Browser (§ 25 TDDDG)“:** neue Zeile aufnehmen:
   `gmr-google-bindung` · sessionStorage · zufälliger Wert, der die Google-Anmeldung an diesen Browser bindet · bis zum Ende der Anmeldung bzw. Schließen des Tabs
   (unbedingt erforderlich für den gewünschten Dienst, § 25 Abs. 2 Nr. 2 TDDDG).
3. **Abschnitt „Konten und 2FA“ / „Dokumenten-Uploads“:** Hinweis, dass Konten über die bestätigte E-Mail-Adresse geführt werden (Code, Link oder Google).
4. **Übersichtstabelle Zwecke und Rechtsgrundlagen (Zeile Google-Login):** „E-Mail-Adresse (von Google bestätigt) · Art. 6 Abs. 1 lit. b und lit. a DSGVO“.
5. **Auftragsverarbeitung/Dienstleister:** Cloudflare (Worker, Datenbank, Speicher) ist für den Beleg-Upload ohnehin gesondert zu prüfen; die Google-Anmeldung läuft über denselben Worker.

## 3. Fragen an die Rechtsberatung

1. Genügt die Einordnung Art. 6 Abs. 1 lit. b (Anmeldung) plus lit. a (Einwilligung durch Klick auf die Google-Schaltfläche), oder ist eine gesonderte Einwilligungsabfrage vor der Weiterleitung nötig?
2. Ist die Rollenverteilung (Google als eigener Verantwortlicher, keine gemeinsame Verantwortlichkeit nach Art. 26 DSGVO) vertretbar?
3. Reicht der Hinweis auf das EU-US Data Privacy Framework als Drittlandgrundlage? Der Rechtsstand des Rahmens sollte zum Veröffentlichungszeitpunkt aktuell geprüft werden.
4. Sind die Hinweise neben der Schaltfläche („Google gibt uns nur diese bestätigte E-Mail-Adresse weiter“) ausreichend als Transparenzhinweis (Art. 13 DSGVO), oder soll ein Zwei-Klick-Hinweis davorgeschaltet werden?
5. Besonderheit der Zielgruppe (Menschen mit Glücksspielproblemen, Art. 9 DSGVO im weiteren Verfahren): Bestehen Bedenken, dass allein die Anmeldung über Google (Google erfährt, dass sich eine Person bei GetMyRight anmeldet) Rückschlüsse zulässt?
   Mögliche Abhilfe wäre, Google nur für Kanzleien anzubieten und für Spieler beim E-Mail-Code zu bleiben. Der Entwurf geht von beiden Zielgruppen aus.
