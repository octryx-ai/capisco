-- Help pages and platform banners (PostgreSQL).
--
-- Test fixture only: the application schema comes from Hibernate (ddl-auto update) through the
-- entities in ai.octryx.capisco.banner and ...help. This file documents
-- the same tables; every statement is idempotent.
-- Times are UTC (timestamptz). Language codes refer to languages.language_code
-- (logical reference, no foreign key: deactivating a language must not touch content).

-- ---------------------------------------------------------------- Banners

CREATE TABLE IF NOT EXISTS platform_banner (
    id             BIGSERIAL PRIMARY KEY,
    uuid           VARCHAR(36)  NOT NULL UNIQUE,
    kind           VARCHAR(20)  NOT NULL CHECK (kind IN ('INFO', 'WARNING', 'MAINTENANCE')),
    dismissible    BOOLEAN      NOT NULL,          -- MAINTENANCE is always stored as false
    starts_at      TIMESTAMP WITH TIME ZONE,       -- null = immediately
    ends_at        TIMESTAMP WITH TIME ZONE,       -- null = open end
    enabled        BOOLEAN      NOT NULL DEFAULT TRUE,
    application_id BIGINT,                         -- null = every application
    roles          VARCHAR(1000),                  -- comma separated, null = every role
    link_url       VARCHAR(1000),                  -- https://... or /relative only
    created_at     TIMESTAMP WITH TIME ZONE NOT NULL,
    created_by     VARCHAR(255),
    updated_at     TIMESTAMP WITH TIME ZONE,
    updated_by     VARCHAR(255),
    revision       BIGINT       NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS platform_banner_text (
    id            BIGSERIAL PRIMARY KEY,
    banner_id     BIGINT       NOT NULL,
    language_code VARCHAR(10)  NOT NULL,
    title         VARCHAR(120) NOT NULL,
    message       VARCHAR(500),                    -- plain text
    created_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    created_by    VARCHAR(255),
    updated_at    TIMESTAMP WITH TIME ZONE,
    updated_by    VARCHAR(255),
    revision      BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT uq_platform_banner_text UNIQUE (banner_id, language_code)
);

-- Kept when the banner is edited; only "show again" (reset-dismissals) removes them.
CREATE TABLE IF NOT EXISTS platform_banner_dismissal (
    id           BIGSERIAL PRIMARY KEY,
    banner_id    BIGINT       NOT NULL,
    username     VARCHAR(255) NOT NULL,
    dismissed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    created_by   VARCHAR(255),
    updated_at   TIMESTAMP WITH TIME ZONE,
    updated_by   VARCHAR(255),
    revision     BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT uq_platform_banner_dismissal UNIQUE (banner_id, username)
);

-- ---------------------------------------------------------------- Help pages

CREATE TABLE IF NOT EXISTS help_page (
    id                 BIGSERIAL PRIMARY KEY,
    uuid               VARCHAR(36) NOT NULL UNIQUE,
    slug               VARCHAR(80) NOT NULL UNIQUE,   -- [a-z0-9-]{1,80}
    is_default         BOOLEAN     NOT NULL DEFAULT FALSE,  -- at most one: the general help
    published_revision BIGINT,                         -- null = never published
    created_at         TIMESTAMP WITH TIME ZONE NOT NULL,
    created_by         VARCHAR(255),
    updated_at         TIMESTAMP WITH TIME ZONE,
    updated_by         VARCHAR(255),
    revision           BIGINT      NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS help_page_content (
    id               BIGSERIAL PRIMARY KEY,
    page_id          BIGINT       NOT NULL,
    language_code    VARCHAR(10)  NOT NULL,
    title            VARCHAR(160) NOT NULL,        -- draft title
    draft_json       TEXT,                         -- TipTap/ProseMirror document
    draft_html       TEXT,                         -- cleaned with jsoup on the server
    draft_changed_at TIMESTAMP WITH TIME ZONE,     -- for "translation is behind"
    published_title  VARCHAR(160),
    published_json   TEXT,
    published_html   TEXT,
    published_at     TIMESTAMP WITH TIME ZONE,
    published_by     VARCHAR(255),
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL,
    created_by       VARCHAR(255),
    updated_at       TIMESTAMP WITH TIME ZONE,
    updated_by       VARCHAR(255),
    revision         BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT uq_help_page_content UNIQUE (page_id, language_code)
);

-- One target has at most one help page.
CREATE TABLE IF NOT EXISTS help_page_assignment (
    id          BIGSERIAL PRIMARY KEY,
    page_id     BIGINT      NOT NULL,
    target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('APPLICATION', 'PAGE', 'MENU_ITEM')),
    target_id   BIGINT      NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    created_by  VARCHAR(255),
    updated_at  TIMESTAMP WITH TIME ZONE,
    updated_by  VARCHAR(255),
    revision    BIGINT      NOT NULL DEFAULT 0,
    CONSTRAINT uq_help_page_assignment_target UNIQUE (target_type, target_id)
);
CREATE INDEX IF NOT EXISTS idx_help_page_assignment_page ON help_page_assignment (page_id);

CREATE TABLE IF NOT EXISTS help_asset (
    id           BIGSERIAL PRIMARY KEY,
    uuid         VARCHAR(36) NOT NULL UNIQUE,
    page_id      BIGINT      NOT NULL,
    content_type VARCHAR(40) NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
    bytes        BYTEA       NOT NULL CHECK (octet_length(bytes) <= 2097152),
    size_bytes   BIGINT      NOT NULL,
    sha256       VARCHAR(64) NOT NULL,
    created_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    created_by   VARCHAR(255),
    updated_at   TIMESTAMP WITH TIME ZONE,
    updated_by   VARCHAR(255),
    revision     BIGINT      NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_help_asset_page ON help_asset (page_id);

-- ---------------------------------------------------------------- Menu entries
-- Also done on every start by help/HelpMenuInitializer (only if the path is missing).

INSERT INTO menu_items (title, path, icon, translation_key, position, parent_id, application_id, external, visible, type, uuid)
SELECT e.title, e.path, e.icon, e.tkey,
       (SELECT COALESCE(MAX(position), 0) FROM menu_items WHERE parent_id = s.id) + e.step,
       s.id, s.application_id, FALSE, TRUE, 'item', gen_random_uuid()::text
FROM (VALUES ('Banner', '/system/banners', 'Megaphone', 'navigation.banners', 10),
             ('Help pages', '/system/help', 'BookOpen', 'navigation.helpPages', 20)) AS e(title, path, icon, tkey, step)
CROSS JOIN (SELECT id, application_id FROM menu_items WHERE type = 'section' AND title = 'System' AND parent_id IS NULL LIMIT 1) s
WHERE NOT EXISTS (SELECT 1 FROM menu_items m WHERE m.path = e.path);

INSERT INTO menu_item_roles (menu_item_id, role)
SELECT m.id, 'ADMIN' FROM menu_items m
WHERE m.path IN ('/system/banners', '/system/help')
  AND NOT EXISTS (SELECT 1 FROM menu_item_roles r WHERE r.menu_item_id = m.id AND r.role = 'ADMIN');
