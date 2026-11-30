# Loga operatorów płatności, przewoźników i integracji

Pliki w `frontend/apps/merchant-dashboard/public/brands/`. Pokazujemy je wyłącznie informacyjnie (który operator / przewoźnik
jest podłączony) — to znaki towarowe ich właścicieli. Nie rysujemy zamienników: marki bez pliku
panel pokazuje nazwą na neutralnym kafelku (`sv-brand-logo`). Pliki SVG sprawdzone pod kątem skryptów (brak).

Kopia plików kurierów i płatności jest też w `templates/_shared/brands/` — sklep pokazuje je w zamówieniu przy
podłączonych kurierach i operatorze płatności (`/_shop/brands/…`, fragmenty `shop-brand-logo` i `shop-accepts`). Logo
nośnika płatności (BLIK, Visa, Mastercard) pojawia się tylko przy operatorze, który na pewno je obsługuje.

| Plik | Źródło | Licencja pliku |
|---|---|---|
| `blik.jpg` | [File:Blik logo.jpg](https://commons.wikimedia.org/wiki/File%3ABlik_logo.jpg) | Public domain |
| `dhl.svg` | [File:DHL Logo.svg](https://commons.wikimedia.org/wiki/File%3ADHL_Logo.svg) | Public domain |
| `dpd.svg` | [File:DPD logo (2015).svg](https://commons.wikimedia.org/wiki/File%3ADPD_logo_%282015%29.svg) | Public domain |
| `gls.svg` | [File:GLS Logo 2021.svg](https://commons.wikimedia.org/wiki/File%3AGLS_Logo_2021.svg) | Public domain |
| `inpost.svg` | [File:InPost logo.svg](https://commons.wikimedia.org/wiki/File%3AInPost_logo.svg) | Public domain |
| `orlen.svg` | [File:Orlen paczka logo.svg](https://commons.wikimedia.org/wiki/File%3AOrlen_paczka_logo.svg) | Public domain |
| `poczta.svg` | [File:Poczta Polska.svg](https://commons.wikimedia.org/wiki/File%3APoczta_Polska.svg) | Public domain |
| `przelewy24.png` | [File:Przelewy24 logo.png](https://commons.wikimedia.org/wiki/File%3APrzelewy24_logo.png) | CC BY 4.0 |
| `stripe.svg` | [File:Stripe Logo, revised 2016.svg](https://commons.wikimedia.org/wiki/File%3AStripe_Logo%2C_revised_2016.svg) | Public domain |
| `ups.svg` | [File:United Parcel Service logo 2014.svg](https://commons.wikimedia.org/wiki/File%3AUnited_Parcel_Service_logo_2014.svg) | Public domain |
| `furgonetka.svg` | logo ze strony furgonetka.pl (`/images/menu/furgonetka-logo-web.svg`) | znak towarowy Furgonetka — użycie informacyjne |
| `apaczka.png` | logo ze strony apaczka.pl (`/app/uploads/2024/05/cropped-Apaczka-Full-Logotype-Full-Color-768x233.png`) | znak towarowy Apaczka/Alsendo — użycie informacyjne |
| `googlepay.svg` | [File:Google Pay Logo (2020).svg](https://commons.wikimedia.org/wiki/File:Google_Pay_Logo_(2020).svg) | PD-textlogo |
| `applepay.svg` | [File:Apple Pay logo.svg](https://commons.wikimedia.org/wiki/File:Apple_Pay_logo.svg) | PD-textlogo |
| `visa.svg` | [File:Visa Inc. logo (2021–present).svg](https://commons.wikimedia.org/wiki/File:Visa_Inc._logo_(2021%E2%80%93present).svg) | PD-textlogo |
| `mastercard.svg` | [File:Mastercard 2019 logo.svg](https://commons.wikimedia.org/wiki/File:Mastercard_2019_logo.svg) | PD-textlogo |
| `payu.svg` | [File:PayU.svg](https://commons.wikimedia.org/wiki/File:PayU.svg) | PD-textlogo |
| `paypal.svg` | [File:PayPal.svg](https://commons.wikimedia.org/wiki/File:PayPal.svg) | PD-textlogo |
| `fedex.svg` | [File:FedEx Express.svg](https://commons.wikimedia.org/wiki/File:FedEx_Express.svg) | PD-textlogo |
| `tpay.png` | logo ze strony tpay.com (`/user/themes/tpay-trusted-payments/assets/footer/tpay-brand-logo-short.png`) | znak towarowy Tpay — użycie informacyjne |
| `allegro.svg` | [File:Allegro.pl sklep.svg](https://commons.wikimedia.org/wiki/File:Allegro.pl_sklep.svg) | PD-textlogo |
| `meta.svg` | [File:Meta Platforms Inc. logo.svg](https://commons.wikimedia.org/wiki/File:Meta_Platforms_Inc._logo.svg) | PD-textlogo |
| `baselinker.svg` | logo ze strony base.com (`/assets/images/base-black.svg`; BaseLinker działa teraz jako Base) | znak towarowy Base/BaseLinker — użycie informacyjne |
| `fakturownia.svg` | logo ze strony fakturownia.pl (`assets2.intum.net/1/cms/assets/fakturownia-logo.svg`) | znak towarowy Fakturownia — użycie informacyjne |
| `ceneo.svg` | logo ze strony ceneo.pl (`/Content/img/icons/logo-ceneo-simple-orange.svg`) | znak towarowy Ceneo — użycie informacyjne |
| `google.png` | logo Google („G”) z `www.gstatic.com/images/branding/googleg/1x/googleg_standard_color_128dp.png` | znak towarowy Google — użycie informacyjne |
| `google-merchant.png` | ikona Google Merchant Center (`www.gstatic.com/images/branding/product/2x/merchant_center_64dp.png`) | znak towarowy Google — użycie informacyjne |

Przed produkcją warto zastąpić je plikami z oficjalnych pakietów prasowych / wytycznych marki każdej firmy.
