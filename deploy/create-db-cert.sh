#!/bin/sh
set -eu

if [ "$#" -ne 1 ]; then
  printf 'Usage: sh deploy/create-db-cert.sh PUBLIC_IPV4\n' >&2
  exit 2
fi

umask 077
mkdir .tls
ca_dir=$(mktemp -d)
trap 'rm -rf "$ca_dir"' EXIT

openssl req -new -x509 -newkey rsa:3072 -nodes -days 365 -sha256 \
  -subj '/CN=Todo 336587 PostgreSQL CA' \
  -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
  -addext 'keyUsage=critical,keyCertSign,cRLSign' \
  -keyout "$ca_dir/ca.key" -out .tls/db-ca.crt

openssl req -new -newkey rsa:3072 -nodes -sha256 \
  -subj "/CN=$1" -addext "subjectAltName=IP:$1" \
  -addext 'extendedKeyUsage=serverAuth' \
  -keyout .tls/db.key -out "$ca_dir/db.csr"

openssl x509 -req -in "$ca_dir/db.csr" -CA .tls/db-ca.crt -CAkey "$ca_dir/ca.key" \
  -out .tls/db.crt -days 365 -sha256 -copy_extensions copy

openssl verify -CAfile .tls/db-ca.crt -verify_ip "$1" .tls/db.crt
