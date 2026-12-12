-- Groups start with debts shown as recorded; users opt into simplification in group settings.
ALTER TABLE groups ALTER COLUMN simplify_debts SET DEFAULT false;
