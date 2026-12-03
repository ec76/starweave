# ADR 0001: Leave Azure for free development hosting

Status: Accepted (2026-12-03)

## Context

Azure free access is ending. Starweave used Azure Static Web Apps (Free) for
`apps/web`, App Service Linux for Called Together, Azure SQL for its data, and
Entra ID tokens (managed identity or Azure CLI) for SQL authentication. Called
Together's data layer is SQL Server-specific: T-SQL migrations, `mssql`/`tedious`
and the Kysely `MssqlDialect`.

## Decision

- Local development uses SQL Server 2025 Developer edition in Docker with a SQL
  login. SQL authentication becomes configuration (`SQL_AUTH`), so the managed
  identity path stays available for a future paid Azure production environment.
- `apps/web` moves to Cloudflare (static assets are free and unlimited).
- No hosted Called Together environment until a near-term demo/dev site is
  designed (TASKS.md). The default candidate is Render's free web service with the
  Azure SQL Database free offer, which keeps the SQL Server engine and avoids a
  Postgres rewrite. A Postgres port (Neon) remains the alternative.
- Cloud-specific behavior (deployed-environment detection, SQL identity, email)
  sits behind environment configuration, not hosting-specific variables such as
  App Service's `WEBSITE_*`.

## Consequences

- Local development needs Docker Desktop and no Azure account.
- Local SQL uses a password login and a self-signed certificate; certificate
  trust is allowed only for loopback hosts.
- Entra-based runtime-permission verification scripts need SQL-login equivalents.
- Azure resources are deleted by the owner using the cleanup checklist in
  `docs/ai/HANDOFF.md` only after replacements are verified.
