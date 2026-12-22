-- Keyset pages order by (date, created_at, id): the old index lacked created_at, so every group page sorted.
-- Plain CREATE INDEX (migrations run in a tx): briefly blocks expense writes; fine at this table size.
CREATE INDEX IF NOT EXISTS expenses_group_page_idx ON expenses (group_id, date DESC, created_at DESC, id DESC);
DROP INDEX IF EXISTS expenses_group_date_idx;
