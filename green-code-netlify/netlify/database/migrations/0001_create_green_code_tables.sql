CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  study_days INTEGER NOT NULL DEFAULT 0,
  icon TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS study_days (
  date DATE PRIMARY KEY,
  studied BOOLEAN NOT NULL,
  language TEXT,
  minutes INTEGER NOT NULL DEFAULT 0 CHECK (minutes BETWEEN 0 AND 1440),
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS projects (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  language TEXT DEFAULT '',
  github TEXT DEFAULT '',
  code TEXT DEFAULT '',
  status TEXT DEFAULT 'Em andamento',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO goals (id, name, progress, study_days, icon) VALUES
  ('javascript', 'JavaScript', 0, 0, 'JS'),
  ('python', 'Python', 0, 0, 'Py'),
  ('html', 'HTML', 0, 0, '5'),
  ('css', 'CSS', 0, 0, '#')
ON CONFLICT (id) DO NOTHING;
