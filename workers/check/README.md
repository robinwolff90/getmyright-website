# gmr-check – Backend für getmyright.de/check/

- Worker `gmr-check`, Route `getmyright.de/api/check*` (gleicher Ursprung wie die Seite).
- Speicherung: D1 `gmr-check` (Zuständigkeit EU), Tabelle `anfragen` (siehe `schema.sql`). Keine IP-Adressen, kein User-Agent.
- Abruf der Anfragen: Cloudflare-Dashboard > Storage & Databases > D1 > gmr-check > Console, z. B. `SELECT * FROM anfragen ORDER BY id DESC;`
- Löschfrist: täglicher Cron (03:23 UTC) löscht Einträge älter als `RETENTION_DAYS` (180).
- Schutz: Honeypot `website`, Zeitfalle `t` (≥ 3 s), Origin-Prüfung, Ratelimit 5/min pro IP, serverseitige Validierung.
- E-Mail-Benachrichtigung: vorbereitet, aber aus. Sie braucht Cloudflare Email Sending für getmyright.de (DNS-Einträge für eine Sende-Subdomain) und ein `send_email`-Binding `MAIL`. Die Mail enthält bewusst keine Antworten oder Kontaktdaten, nur die Nummer der Anfrage.
- Deploy: `npx wrangler deploy` in diesem Ordner (Erstdeploy erfolgte über die Cloudflare-API).
