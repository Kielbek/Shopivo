-- "Zaloguj się przez Google" do panelu Sklepo: klient OAuth platformy ustawiany w panelu admina.
-- Sekret jest szyfrowany (AES-256-GCM, związany z dostawcą) i nigdy nie wraca do przeglądarki.
-- Brak wiersza = konfiguracja ze zmiennych środowiskowych (profil "google"), jeśli jest.
CREATE TABLE platform_login_providers
(
    provider                varchar(30) PRIMARY KEY,
    enabled                 boolean     NOT NULL DEFAULT false,
    client_id               varchar(200),
    client_secret_encrypted text,
    updated_by              uuid REFERENCES users (id),
    updated_at              timestamptz NOT NULL DEFAULT now()
);
