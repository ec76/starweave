# Proving a SQL fix

Use this when a review finding touches `apps/called-together/database/` (a migration or an integration fixture) or a repository's SQL.

## Target a disposable database

The integration fixtures (`database/verification/*.integration.sql`) commit fictional data and refuse a non-empty database. Each run needs a fresh one whose name ends in `_migration_test`, in the Docker SQL container (`starweave-called-together-sql-1`, sqlcmd at `/opt/mssql-tools18/bin/sqlcmd -C`).

1. Copy `.env.local.off` to a scratch env file, changing only `SQL_DATABASE` to the disposable name.
2. Drop and recreate that database with sqlcmd. Read the SQL login from `.env.local.off` **inside a subshell** (`( set -a; . ./.env.local.off; set +a; docker exec ... )`).
   - Exported `SQL_*` variables override `--env-file`. If they leak into the shell that runs `db:migrate`, the migration hits the local `called_together` database instead, and its history then blocks every later migrate.
3. Run `npm run db:migrate -- --env-file=<scratch env> --apply`. Check that the `SQL target:` line names the disposable database.

## Run the fixture

A fixture checks that it is in the right database through session context. Prepend this line, copy the result into the container with `docker cp`, and run it with `sqlcmd -b -I -d <db> -i <file>`:

```sql
EXEC sys.sp_set_session_context @key=N'CalledTogetherVerificationDatabase', @value=N'<db>';
```

In Git Bash, set `MSYS_NO_PATHCONV=1` for `docker exec` and `docker cp`, and give `docker cp` a `C:/...` source path.

- **Red:** the new fixture case fails with its own `THROW 534xx` message.
- **Green:** the fixture's final `PRINT` line appears.

Recreate the database before every run.

## Before the demo

Never apply anything to the demo from here. If a migration's content changed, tell the owner to run `db:status` against `.env.demo` (it is read-only) and to apply only after merge. The demo may need a temporary firewall rule, and the free-offer database may need waking first.
