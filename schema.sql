-- Run as owner in a dedicated database.
BEGIN;
CREATE SCHEMA IF NOT EXISTS todo;
CREATE TABLE IF NOT EXISTS todo.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "ownerLogin" text NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  done boolean NOT NULL DEFAULT false,
  "runId" text NOT NULL CHECK ("runId" ~ '^[A-Za-z0-9_-]{1,64}$'),
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_list ON todo.tasks ("ownerLogin", "runId", "createdAt", id);
COMMIT;
