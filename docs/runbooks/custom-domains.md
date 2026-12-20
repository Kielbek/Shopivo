# Domena własna sklepu nie działa

Domeny własne obsługuje Cloudflare for SaaS (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`; `docs/DEPLOYMENT.md` §4).
Zadanie `domains.check` sprawdza domeny co 2 min (`shopivo.domains.check-cron`): `PENDING_VERIFICATION` → `ACTIVE` albo `FAILED`.

## Sprawdź

1. Panel sprzedawcy → Ustawienia → Domeny: status i instrukcja, którą widzi sprzedawca.
2. DNS domeny: `CNAME www.<domena> → customers.shopivo.pl` (apex: ALIAS/CNAME flattening lub przekierowanie apex → www). Najczęstszy błąd: rekord A zamiast CNAME albo włączone proxy u innego dostawcy CDN.
3. Cloudflare → SSL/TLS → Custom Hostnames: status hostname i certyfikatu (walidacja, wygaśnięcie).
4. Logi backendu (`domains`) — błędy API Cloudflare (np. wygasły token, brak uprawnień `Custom Hostnames`).

## Działaj

- Błąd po stronie DNS sprzedawcy → wyślij mu dokładną instrukcję z panelu; po poprawce status zmieni się sam w ciągu kilku minut.
- Token Cloudflare wygasł/odebrano uprawnienia → nowy token (`SSL and Certificates: Edit` + `Custom Hostnames`), sekret, wdrożenie.
- Sklep zawsze działa też pod adresem w domenie platformy (`<sklep>.shopivo.pl`) — można go podać klientom na czas naprawy.
