-- B-35: the old users_check (status ↔ password) went with passwords in 0005. Tie 'deleted' to the
-- anonymized email deleteAccount writes, so a half-deleted row can't exist. NOT VALID: checks new and
-- changed rows only, so existing production data can't fail this deploy.
ALTER TABLE users ADD CONSTRAINT users_deleted_email
  CHECK ((status = 'deleted') = (email LIKE 'deleted+%@invalid')) NOT VALID;
