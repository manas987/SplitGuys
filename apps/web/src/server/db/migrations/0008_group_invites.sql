-- Join-by-link: one random code per group, created on first share, replaced by "Reset link". NULL = no link yet.
ALTER TABLE groups ADD COLUMN invite_code uuid UNIQUE;
