-- Instance shell branding is independent of page layouts and active widget themes.
CREATE TABLE IF NOT EXISTS instance_design (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    tokens TEXT NOT NULL DEFAULT '{}',
    revision BIGINT NOT NULL DEFAULT 0
);
INSERT INTO instance_design (id, tokens, revision) VALUES (1, '{}', 0) ON CONFLICT (id) DO NOTHING;
