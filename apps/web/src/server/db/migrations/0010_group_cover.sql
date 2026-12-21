-- F-13: optional group cover photo. Nullable, so old clients and existing rows are unaffected.
-- Key is a server-generated `<uuid>.<ext>` in the receipts store (see server/storage.ts); the type comes from the ext.
ALTER TABLE groups ADD COLUMN cover_key text;
