-- Run once in a new dedicated database, using interactive psql as its owner.
BEGIN;
CREATE ROLE todo_app LOGIN;
CREATE ROLE todo_review LOGIN;
REVOKE ALL ON DATABASE :"DBNAME" FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE :"DBNAME" TO todo_app, todo_review;
GRANT USAGE ON SCHEMA todo TO todo_app, todo_review;
GRANT SELECT, INSERT, UPDATE, DELETE ON todo.tasks TO todo_app, todo_review;
\getenv app_password TODO_APP_PASSWORD
\getenv review_password TODO_REVIEW_PASSWORD
\if :{?app_password}
ALTER ROLE todo_app PASSWORD :'app_password';
\else
\password todo_app
\endif
\if :{?review_password}
ALTER ROLE todo_review PASSWORD :'review_password';
\else
\password todo_review
\endif
COMMIT;
