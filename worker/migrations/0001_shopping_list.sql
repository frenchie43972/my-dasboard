-- Shared shopping list. Deleted items keep a timestamp for 14 days before they are removed.
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  deleted INTEGER
);

-- Wrong passcode attempts per address, for the lockout.
CREATE TABLE IF NOT EXISTS fails (
  ip TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  since INTEGER NOT NULL
);
