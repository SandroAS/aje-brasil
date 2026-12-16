-- AJE-Brasil :: schema inicial

CREATE TABLE states (
    uf          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    region      TEXT NOT NULL,
    email       TEXT,
    phone       TEXT,
    whatsapp    TEXT,
    instagram   TEXT,
    website     TEXT,
    city        TEXT,
    address     TEXT,
    about       TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Pessoas (representantes atuais, antigos e futuros). Uma pessoa pode ou não ter login.
CREATE TABLE people (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug          TEXT NOT NULL UNIQUE,
    full_name     TEXT NOT NULL,
    photo_url     TEXT,
    headline      TEXT,
    bio           TEXT,
    contact_email TEXT,
    contact_phone TEXT,
    show_contact  BOOLEAN NOT NULL DEFAULT TRUE,
    linkedin      TEXT,
    instagram     TEXT,
    website       TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'MEMBER')),
    person_id     UUID REFERENCES people(id) ON DELETE SET NULL,
    active        BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE invites (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'MEMBER')),
    token_hash    TEXT NOT NULL UNIQUE,
    invited_by    UUID REFERENCES users(id) ON DELETE SET NULL,
    person_id     UUID REFERENCES people(id) ON DELETE SET NULL,
    state_uf      TEXT REFERENCES states(uf),
    mandate_title TEXT,
    message       TEXT,
    expires_at    TIMESTAMPTZ NOT NULL,
    accepted_at   TIMESTAMPTZ,
    revoked_at    TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mandatos: quem representa (ou representou / representará) cada estado.
CREATE TABLE mandates (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id  UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    state_uf   TEXT NOT NULL REFERENCES states(uf),
    title      TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date   DATE,
    notes      TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_date IS NULL OR end_date >= start_date)
);
CREATE INDEX mandates_state_idx ON mandates (state_uf, start_date DESC);
CREATE INDEX mandates_person_idx ON mandates (person_id);

-- Feed de publicações (notícias, eventos, palestras…)
CREATE TABLE posts (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug           TEXT NOT NULL UNIQUE,
    title          TEXT NOT NULL,
    excerpt        TEXT,
    body           TEXT NOT NULL DEFAULT '',
    cover_url      TEXT,
    kind           TEXT NOT NULL CHECK (kind IN ('NOTICIA', 'EVENTO', 'PALESTRA', 'ARTIGO', 'COMUNICADO')),
    state_uf       TEXT REFERENCES states(uf),
    video_url      TEXT,
    event_at       TIMESTAMPTZ,
    event_location TEXT,
    status         TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
    author_id      UUID REFERENCES users(id) ON DELETE SET NULL,
    published_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    search         TSVECTOR GENERATED ALWAYS AS (
        setweight(to_tsvector('portuguese', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('portuguese', coalesce(excerpt, '')), 'B') ||
        setweight(to_tsvector('portuguese', coalesce(body, '')), 'C')
    ) STORED
);
CREATE INDEX posts_pub_idx ON posts (status, published_at DESC);
CREATE INDEX posts_search_idx ON posts USING GIN (search);

-- Acervo: base de conhecimento (legislação, perguntas, textos, vídeos, documentos)
CREATE TABLE categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL,
    slug        TEXT NOT NULL UNIQUE,
    description TEXT,
    sort_order  INT NOT NULL DEFAULT 0
);

CREATE TABLE library_items (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            TEXT NOT NULL UNIQUE,
    title           TEXT NOT NULL,
    kind            TEXT NOT NULL CHECK (kind IN ('TEXTO', 'LEGISLACAO', 'PERGUNTA', 'VIDEO', 'DOCUMENTO')),
    category_id     UUID REFERENCES categories(id) ON DELETE SET NULL,
    summary         TEXT,
    body            TEXT NOT NULL DEFAULT '',
    legal_reference TEXT,
    file_url        TEXT,
    file_name       TEXT,
    video_url       TEXT,
    tags            TEXT[] NOT NULL DEFAULT '{}',
    status          TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
    author_id       UUID REFERENCES users(id) ON DELETE SET NULL,
    published_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    search          TSVECTOR GENERATED ALWAYS AS (
        setweight(to_tsvector('portuguese', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('portuguese', coalesce(legal_reference, '')), 'A') ||
        setweight(to_tsvector('portuguese', coalesce(summary, '')), 'B') ||
        setweight(to_tsvector('portuguese', coalesce(body, '')), 'C')
    ) STORED
);
CREATE INDEX library_pub_idx ON library_items (status, published_at DESC);
CREATE INDEX library_search_idx ON library_items USING GIN (search);
CREATE INDEX library_tags_idx ON library_items USING GIN (tags);

CREATE TABLE uploads (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_name TEXT NOT NULL,
    stored_name   TEXT NOT NULL,
    mime          TEXT NOT NULL,
    size_bytes    BIGINT NOT NULL,
    uploaded_by   UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Conteúdo institucional editável (sobre, missão, redes…)
CREATE TABLE site_settings (
    id         INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    data       JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
