#!/bin/sh
set -eu

install -d -o postgres -g postgres -m 0700 /run/todo-tls
install -o postgres -g postgres -m 0644 /etc/todo/db.crt /run/todo-tls/db.crt
install -o postgres -g postgres -m 0600 /etc/todo/db.key /run/todo-tls/db.key
exec docker-entrypoint.sh "$@"
