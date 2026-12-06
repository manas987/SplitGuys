CREATE TABLE rate_limits (               -- fixed-window counters shared by every app instance
  key      text PRIMARY KEY,             -- e.g. 'login:1.2.3.4', 'login-fail:a@b.c|1.2.3.4'
  reset_at timestamptz NOT NULL,         -- window end; rows past it are dead and swept
  count    int NOT NULL
);
CREATE INDEX rate_limits_reset_at_idx ON rate_limits (reset_at);
