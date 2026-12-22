-- Profile photo of a panel user (one per account, not tied to any store, so no RLS like the other user_* tables).
-- Stored as a small square JPEG made on the server (256 px, no EXIF): uploaded by the user, or copied once from the
-- Google account on sign-in — never hot-linked, so the panel does not send viewers' IPs to Google.
CREATE TABLE user_avatars
(
    user_id    uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    image      bytea       NOT NULL,
    source     text        NOT NULL CHECK (source IN ('UPLOAD', 'GOOGLE')),
    -- For GOOGLE: SHA-256 of the provider's picture URL, so the copy is refreshed only when the photo changes.
    source_ref text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT user_avatars_size CHECK (octet_length(image) <= 262144)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON user_avatars TO ${appRole};
