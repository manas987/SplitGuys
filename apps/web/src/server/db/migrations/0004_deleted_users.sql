-- Account deletion anonymizes the row (history stays): status 'deleted', no password,
-- email 'deleted+<id>@invalid' (unique, non-routable) so the real address is free for a new signup.
ALTER TABLE users DROP CONSTRAINT users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('active','invited','deleted'));
