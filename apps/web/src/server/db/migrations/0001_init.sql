CREATE TABLE users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            text NOT NULL CHECK (email = lower(email) AND char_length(email) <= 254),
  name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  password_hash    text,                                     -- NULL = invited placeholder
  status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited')),
  default_currency text NOT NULL DEFAULT 'USD' CHECK (default_currency ~ '^[A-Z]{3}$'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'active') = (password_hash IS NOT NULL))
);
CREATE UNIQUE INDEX users_email_key ON users (email);

CREATE TABLE sessions (                  -- opaque bearer tokens; only the SHA-256 is stored
  token_hash bytea PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE friendships (               -- one row per unordered pair
  user_low   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_low, user_high),
  CHECK (user_low < user_high)
);
CREATE INDEX friendships_high_idx ON friendships (user_high);

CREATE TABLE groups (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  type             text NOT NULL DEFAULT 'other' CHECK (type IN ('home','trip','couple','other')),
  simplify_debts   boolean NOT NULL DEFAULT true,
  default_currency text NOT NULL CHECK (default_currency ~ '^[A-Z]{3}$'),
  created_by       uuid NOT NULL REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);

CREATE TABLE group_members (
  group_id  uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_user_idx ON group_members (user_id);

CREATE TABLE expenses (                  -- payments are expenses with is_payment = true
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id      uuid REFERENCES groups(id),                 -- NULL = non-group (friends) expense
  description   text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 140),
  details       text CHECK (char_length(details) <= 2000),
  category      text NOT NULL DEFAULT 'general',            -- validated against @repo/core CATEGORIES
  amount_minor  bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 100000000000),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  date          date NOT NULL,
  is_payment    boolean NOT NULL DEFAULT false,
  split_type    text NOT NULL CHECK (split_type IN ('equal','exact','percent','shares','adjustment','payment')),
  split_input   jsonb NOT NULL,          -- raw {payers, split} as submitted (money as strings), to re-open the editor
  created_by    uuid NOT NULL REFERENCES users(id),
  updated_by    uuid NOT NULL REFERENCES users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  deleted_by    uuid REFERENCES users(id),
  CHECK (is_payment = (split_type = 'payment')),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE INDEX expenses_group_date_idx ON expenses (group_id, date DESC, id DESC);

CREATE TABLE expense_shares (
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id),
  paid_minor bigint NOT NULL DEFAULT 0 CHECK (paid_minor >= 0),
  owed_minor bigint NOT NULL DEFAULT 0 CHECK (owed_minor >= 0),
  PRIMARY KEY (expense_id, user_id),
  CHECK (paid_minor > 0 OR owed_minor > 0)
);
CREATE INDEX expense_shares_user_idx ON expense_shares (user_id, expense_id);

-- Σpaid = Σowed = amount, checked at COMMIT so expense + shares can be written in any order.
CREATE FUNCTION check_expense_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE eid uuid;
BEGIN
  IF TG_TABLE_NAME = 'expenses' THEN eid := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN eid := OLD.expense_id;
  ELSE eid := NEW.expense_id; END IF;
  PERFORM 1 FROM expenses e WHERE e.id = eid AND (
    e.amount_minor <> (SELECT coalesce(sum(paid_minor), 0) FROM expense_shares WHERE expense_id = eid) OR
    e.amount_minor <> (SELECT coalesce(sum(owed_minor), 0) FROM expense_shares WHERE expense_id = eid));
  IF FOUND THEN
    RAISE EXCEPTION 'expense % shares do not sum to amount', eid USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER expense_shares_balanced AFTER INSERT OR UPDATE OR DELETE ON expense_shares
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_balanced();
CREATE CONSTRAINT TRIGGER expenses_balanced AFTER INSERT OR UPDATE OF amount_minor ON expenses
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_balanced();

CREATE TABLE comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id),                     -- NULL for system comments
  kind       text NOT NULL CHECK (kind IN ('user','system')),
  content    text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK ((kind = 'user') = (user_id IS NOT NULL))
);
CREATE INDEX comments_expense_idx ON comments (expense_id, created_at);

CREATE TABLE receipts (                  -- one receipt per expense; replacing deletes the old row+file
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id  uuid NOT NULL UNIQUE REFERENCES expenses(id) ON DELETE CASCADE,
  storage_key text NOT NULL UNIQUE,      -- server-generated '<uuid>.<ext>', never user input
  mime_type   text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  size_bytes  integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
  uploaded_by uuid NOT NULL REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE activities (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id   uuid NOT NULL REFERENCES users(id),
  type       text NOT NULL CHECK (type IN (
    'expense_created','expense_updated','expense_deleted','expense_restored','payment_created',
    'comment_created','group_created','group_updated','group_deleted','group_restored',
    'member_added','member_removed','friend_added','friend_removed')),
  group_id   uuid REFERENCES groups(id) ON DELETE CASCADE,
  expense_id uuid REFERENCES expenses(id) ON DELETE CASCADE,
  payload    jsonb NOT NULL DEFAULT '{}',  -- {description, amountMinor:"1234", currencyCode, netByUser:{id:"-500"}, ...}
  visible_to uuid[] NOT NULL,              -- snapshot of who sees it, computed at write time
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activities_visible_idx ON activities USING gin (visible_to);   -- query with visible_to @> ARRAY[$me]::uuid[]
CREATE INDEX activities_created_idx ON activities (created_at DESC, id DESC);
