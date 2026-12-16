CREATE TABLE IF NOT EXISTS vatican_statistics (
  id BIGSERIAL PRIMARY KEY,
  report_year INTEGER NOT NULL,
  parish_slug TEXT NOT NULL,
  parish_name TEXT NOT NULL,
  responsible_name TEXT NOT NULL,
  contact_phone TEXT,
  population INTEGER NOT NULL DEFAULT 0,
  pct_catholic NUMERIC(5,2) NOT NULL DEFAULT 0,
  pct_non_catholic NUMERIC(5,2) NOT NULL DEFAULT 0,
  data JSONB NOT NULL,
  submissions INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (report_year, parish_slug)
);

CREATE INDEX IF NOT EXISTS idx_vatican_statistics_year
  ON vatican_statistics (report_year);
