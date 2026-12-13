-- 002: Google sign-in.
-- Google-only accounts have no password, and each account stores Google's stable,
-- verified account id ("sub").

ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;
