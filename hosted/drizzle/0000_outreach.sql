CREATE TABLE leads (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, company TEXT NOT NULL DEFAULT '',
 service TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL DEFAULT '', contact_phone TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL DEFAULT '', need TEXT NOT NULL DEFAULT '', stage TEXT NOT NULL DEFAULT 'Research',
 follow_up TEXT NOT NULL DEFAULT '', disclosed INTEGER NOT NULL DEFAULT 0, do_not_contact INTEGER NOT NULL DEFAULT 0,
 quote INTEGER NOT NULL DEFAULT 0 CHECK(quote>=0), received INTEGER NOT NULL DEFAULT 0 CHECK(received>=0),
 notes TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX leads_owner ON leads(owner, stage, follow_up);
--> statement-breakpoint
CREATE TABLE activity (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
 channel TEXT NOT NULL, outcome TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX activity_owner ON activity(owner, lead_id, created);
