#!/bin/sh
# Runs once, when the database volume is first created. Creates the restricted role the app
# connects as, and makes every table the owner creates (by migrations) usable by it.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v app_pw="$APP_DB_PASSWORD" <<'SQL'
create role vcp_app login nosuperuser nobypassrls password :'app_pw';
grant usage on schema public to vcp_app;
alter default privileges for role vcp_owner in schema public grant select, insert, update, delete on tables to vcp_app;
alter default privileges for role vcp_owner in schema public grant usage on sequences to vcp_app;
SQL
