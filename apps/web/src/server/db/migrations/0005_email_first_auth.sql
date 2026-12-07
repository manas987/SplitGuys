-- Passwordless (spec §9): every sign-in is an emailed 6-digit code. Passwords and reset links are gone.
CREATE TABLE email_codes (                -- one live code per email; only its SHA-256 is stored
  email      text PRIMARY KEY,
  code_hash  bytea NOT NULL,
  attempts   int NOT NULL DEFAULT 0,      -- wrong guesses; the code dies at 5
  expires_at timestamptz NOT NULL
);
DROP TABLE password_resets;
ALTER TABLE users DROP CONSTRAINT users_check;
ALTER TABLE users DROP COLUMN password_hash;
