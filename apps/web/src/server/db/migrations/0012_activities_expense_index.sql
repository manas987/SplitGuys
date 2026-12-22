-- Deleting a comment scrubs its text from activities by expense_id; expense deletes cascade on it too.
-- Plain CREATE INDEX (migrations run in a tx): briefly blocks activity writes; fine at this table size.
CREATE INDEX IF NOT EXISTS activities_expense_idx ON activities (expense_id) WHERE expense_id IS NOT NULL;
