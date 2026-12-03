#!/bin/sh
set -eu

install -d -o postgres -g postgres -m 0700 /run/todo-tls
install -o postgres -g postgres -m 0644 /etc/todo/db.crt /run/todo-tls/db.crt
install -o postgres -g postgres -m 0600 /etc/todo/db.key /run/todo-tls/db.key
install -o postgres -g postgres -m 0600 /etc/todo/pg_hba.conf /run/todo-tls/pg_hba.conf
install -o postgres -g postgres -m 0600 /etc/todo/10-schema.sql /docker-entrypoint-initdb.d/10-schema.sql
install -o postgres -g postgres -m 0600 /etc/todo/20-roles.sql /docker-entrypoint-initdb.d/20-roles.sql
exec docker-entrypoint.sh "$@"
