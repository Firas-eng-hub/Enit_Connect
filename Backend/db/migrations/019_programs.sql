-- Programs abroad (Mitacs, DAAD, Hungary): guides written by one editor, read by students.
CREATE TABLE IF NOT EXISTS programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  summary TEXT,
  color TEXT NOT NULL DEFAULT '#14304D',
  cover TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- title/content are the editor's draft. Students only ever read the published_* columns.
CREATE TABLE IF NOT EXISTS program_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  position INTEGER NOT NULL DEFAULT 0,
  published_title TEXT,
  published_content JSONB,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS program_pages_program_idx ON program_pages (program_id, position);

-- Starting points. The editor can rename, remove or add programs from the app.
INSERT INTO programs (name, color, position)
SELECT seed.name, seed.color, seed.position
  FROM (VALUES
    ('Mitacs Globalink', '#B42318', 1),
    ('DAAD', '#14304D', 2),
    ('Stipendium Hungaricum (Hungary)', '#1E7B4F', 3)
  ) AS seed (name, color, position)
 WHERE NOT EXISTS (SELECT 1 FROM programs);
