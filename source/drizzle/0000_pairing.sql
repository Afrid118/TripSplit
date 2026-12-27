CREATE TABLE pairing (
  box TEXT NOT NULL,
  peer TEXT NOT NULL,
  packet TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (box,peer)
);
--> statement-breakpoint
CREATE INDEX pairing_expiry ON pairing(expires);
