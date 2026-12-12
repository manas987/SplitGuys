-- One row per Splitwise file a user imported, so the same file can't be imported twice.
CREATE TABLE imports (
  user_id    uuid NOT NULL REFERENCES users(id),
  file_hash  text NOT NULL,                -- sha256 of the file text
  group_id   uuid NOT NULL REFERENCES groups(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, file_hash)
);
