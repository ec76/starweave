# Proving a SQL fix

Use this when a review finding touches `apps/called-together/database/` (a migration or an integration fixture) or a repository's SQL. Run every command from the repository root, as `AGENTS.md` requires.

## Target a disposable database

The integration fixtures (`apps/called-together/database/verification/*.integration.sql`) commit fictional data and refuse a non-empty database. Each run needs a fresh one whose name ends in `_migration_test`. Use the SQL container defined in `compose.yaml`, with its `sqlcmd` (pass `-C`).

Every write is preceded by a check of its target. A later check can only report the damage.

1. **Clear inherited settings.** `env | grep '^SQL_'` must print nothing. Exported `SQL_*` variables override `--env-file`, so a leaked one silently points the migrator at another database. If any are set, open a fresh shell rather than continue.
2. **Make the env file.** Copy `apps/called-together/.env.local.off` to an env file in the session's scratchpad, outside the repository, changing only `SQL_DATABASE` to the disposable name. It holds the SQL login, so it never goes in the repository tree.
3. **Recreate the database.** Read the SQL login inside a subshell, so it can't leak: `( set -a; . apps/called-together/.env.local.off; set +a; docker exec ... )`. The statement checks the name itself before dropping:

   ```sql
   IF RIGHT(N'<db>',15)<>N'_migration_test' THROW 50000,'Not a disposable database.',1;
   IF DB_ID(N'<db>') IS NOT NULL BEGIN ALTER DATABASE [<db>] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [<db>]; END;
   CREATE DATABASE [<db>];
   ```

4. **Check the target read-only.** Run `npm run db:status:called-together -- --env-file=<absolute scratch env path>`. Its `SQL target:` line must name `server=localhost` and the disposable database, with every migration pending. Anything else: stop.
5. **Apply.** Run `npm run db:migrate:called-together -- --env-file=<same path> --apply`.

## Run the fixture

A fixture checks that it is in the right database through session context. Prepend this line, copy the result into the container with `docker cp`, and run it with `sqlcmd -b -I -d <db> -i <file>`:

```sql
EXEC sys.sp_set_session_context @key=N'CalledTogetherVerificationDatabase', @value=N'<db>';
```

In Git Bash, set `MSYS_NO_PATHCONV=1` for `docker exec` and `docker cp`, and give `docker cp` a `C:/...` source path.

- **Red:** the new case fails with the `THROW` number and message you wrote for it in that fixture.
- **Green:** the fixture's final `PRINT` line appears.

Recreate the database (steps 3–5) before every run.

## Before the demo

Never apply anything to the demo from here. If a migration's content changed, tell the owner to run `npm run db:status:called-together -- --env-file=.env.demo` (it is read-only) and to apply only after merge. The demo may need a temporary firewall rule, and the free-offer database may need waking first.
