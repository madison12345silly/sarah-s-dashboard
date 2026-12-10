#!/usr/bin/env bash
# Local Supabase-compatible stack for environments without Docker:
# Postgres 16 + Supabase Auth + PostgREST + a tiny router on :54321.
# If you have Docker, prefer `npx supabase start` and ignore this script.
#
#   LOCAL_STACK_BIN   dir containing `postgrest` and `auth` binaries
#   LOCAL_STACK_DATA  dir for the Postgres cluster + logs
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
BIN="${LOCAL_STACK_BIN:?set LOCAL_STACK_BIN}"
DATA="${LOCAL_STACK_DATA:?set LOCAL_STACK_DATA}"
PGBIN=/usr/lib/postgresql/16/bin
SECRET="super-secret-jwt-token-with-at-least-32-characters-long"
PGPORT=54322
mkdir -p "$DATA/logs"; chown -R postgres "$DATA"
as_pg() { su postgres -s /bin/bash -c "$*"; }

if [ ! -f "$DATA/pg/PG_VERSION" ]; then
  as_pg "$PGBIN/initdb -D $DATA/pg -U postgres --auth=trust >/dev/null"
fi
if ! as_pg "$PGBIN/pg_ctl -D $DATA/pg status" >/dev/null 2>&1; then
  as_pg "$PGBIN/pg_ctl -D $DATA/pg -l $DATA/logs/pg.log -o '-p $PGPORT -k /tmp' start" >/dev/null
  sleep 2
fi
export PGHOST=127.0.0.1 PGPORT PGUSER=postgres PGDATABASE=postgres
psql -qv ON_ERROR_STOP=1 -f "$HERE/roles.sql" >/dev/null

ANON=$(node "$HERE/jwt.mjs" anon "$SECRET")
SERVICE=$(node "$HERE/jwt.mjs" service_role "$SECRET")

pkill -f "$BIN/auth" 2>/dev/null || true
pkill -f "$BIN/postgrest" 2>/dev/null || true
pkill -f "$HERE/router.mjs" 2>/dev/null || true
pkill -f "$HERE/smtp-sink.mjs" 2>/dev/null || true

nohup node "$HERE/smtp-sink.mjs" "$DATA/mail.log" >"$DATA/logs/smtp.log" 2>&1 &
nohup node "$HERE/router.mjs" >"$DATA/logs/router.log" 2>&1 &

env GOTRUE_API_HOST=127.0.0.1 PORT=9999 API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 \
  GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:postgres@127.0.0.1:$PGPORT/postgres" \
  GOTRUE_SITE_URL=http://localhost:3000 GOTRUE_URI_ALLOW_LIST="http://localhost:3000/**" \
  GOTRUE_JWT_SECRET="$SECRET" GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated \
  GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
  GOTRUE_DISABLE_SIGNUP=true GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=false \
  GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2500 GOTRUE_SMTP_USER=x GOTRUE_SMTP_PASS=x \
  GOTRUE_SMTP_ADMIN_EMAIL=noreply@localhost GOTRUE_SMTP_SENDER_NAME="Sarah's Dashboard" \
  GOTRUE_MAILER_TEMPLATES_INVITE=http://127.0.0.1:54321/templates/invite.html \
  GOTRUE_MAILER_TEMPLATES_RECOVERY=http://127.0.0.1:54321/templates/recovery.html \
  GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 \
  nohup "$BIN/auth" >"$DATA/logs/auth.log" 2>&1 &

cat >"$DATA/postgrest.conf" <<CONF
db-uri = "postgres://authenticator:postgres@127.0.0.1:$PGPORT/postgres"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$SECRET"
server-host = "127.0.0.1"
server-port = 3001
CONF
# Wait for Auth to create the auth schema before PostgREST and migrations.
for i in $(seq 1 30); do psql -tAc "select to_regclass('auth.users') is not null" | grep -q t && break; sleep 1; done
nohup "$BIN/postgrest" "$DATA/postgrest.conf" >"$DATA/logs/postgrest.log" 2>&1 &

cat <<OUT
Local stack up.
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON
SUPABASE_SERVICE_ROLE_KEY=$SERVICE
DATABASE_URL=postgres://postgres@127.0.0.1:$PGPORT/postgres
OUT
