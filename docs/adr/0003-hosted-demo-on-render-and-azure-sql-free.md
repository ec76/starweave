# ADR 0003: Hosted demo on Render with the Azure SQL free offer

Status: Accepted (2026-12-03)

## Context

ADR 0002 retired Azure-hosted Called Together, so it now runs only locally. ADR
0001 named Render's free web service plus the Azure SQL Database free offer as the
default candidate for a hosted demo, with a Postgres (Neon) port as the
alternative.

The old Azure subscription is disabled. The free SQL offer needs an active
subscription, so this design requires a new one. A Postgres port was sized on
2026-12-03 at roughly one to two weeks: 731 lines of T-SQL migrations, 15 stored
procedures (55 `THROW`s, 18 transaction blocks), about 45 `mssql` query calls in 10
server files, custom error numbers caught in `server/profiles/repository.ts`, and
the runtime permission model with its verification probes. Re-proving the
authentication guarantees on a new engine is the riskiest part.

## Decision

The owner chose to keep SQL Server.

- **Database:** one Azure SQL Database using the free offer (General Purpose,
  serverless) in a new pay-as-you-go subscription. The free-limit behavior is set
  to **"Auto-pause the database until next month"**. It is never set to "Continue
  using database for additional charges". A **$1 monthly budget alert** on the
  subscription is required.
- **Host:** a Render free web service using the native Node runtime (Node 24),
  in Render's Virginia region. The database is in Azure Central US because East
  US and East US 2 were not offered to the subscription; the extra latency is
  acceptable for a demo.
  Render builds the standalone package from the repository
  (`npm run package:called-together`) and starts it from the artifact root with
  `HOSTNAME=0.0.0.0 node apps/called-together/server.js`. Render sets `PORT`.
- **Detection:** Render sets `RENDER`, which `server/hosting.ts` already treats as
  hosted. No code change is needed. Every rule for hosted environments applies:
  development-only features are refused, operators refuse to run there, and
  `SQL_AUTH` must be set explicitly.
- **SQL identities:** the server enables SQL authentication.
  - The **server admin login** is used only from the owner's machine for
    migrations and bootstrap. The operator CLIs refuse hosted environments, so
    they never run on Render.
  - The app connects as a **contained database user with a password**
    (`SQL_AUTH=sql-password`), granted only the runtime contract in
    `database/verification/password-runtime-permissions.sql`. It is never the
    admin login.
  - Both passwords use only the characters `database.ts` accepts:
    12–128 of `A-Z a-z 0-9 ! @ % * _ . -`.
- **Network:** connections use TLS 1.2 or later with certificate validation;
  the loopback-only certificate trust does not apply. Public access is limited
  to selected networks, and "Allow Azure services" stays off. The firewall
  admits only Render's published outbound ranges for Virginia (74.220.49.0/24
  and 74.220.57.0/24 on 2026-12-03). Render can change these. If the demo
  suddenly cannot reach SQL, compare the firewall with the service's outbound
  list in Render.
- **Operator access:** migrations, permission grants and bootstrap run from the
  owner's machine. A temporary firewall rule admits only the owner's current
  public IPv4 address (/32) and is deleted afterwards. The admin password never
  goes to Render or GitHub. GitHub Actions and Render were rejected for this:
  runners have no fixed IP and would need Azure credentials to open the
  firewall, and Render's free tier has no shell.
- **Secrets:** `SQL_PASSWORD`, `ADMIN_AUTH_SECRET` and `RESEND_API_KEY` exist
  only as Render environment variables (secret) and in the owner's password
  manager. They never appear in the repository, CI logs or prompts.
  `ADMIN_AUTH_SECRET` is new for this environment and must be exactly 32 bytes
  as unpadded base64url (43 characters), generated locally. A value from
  Render's "Generate" button does not meet that check.
- **Email:** Resend, as previously verified on App Service, with
  `AUTH_EMAIL_RECIPIENT_ALLOWLIST` limited to the owner's address.
- **Authentication:** it starts closed (`ADMIN_AUTH_ENABLED=0`). The owner
  enables it (`ADMIN_AUTH_ENABLED=1`, `ADMIN_AUTH_OWNER_VERIFIED=1`) only after
  migrations, the permission postcheck and the bootstrap succeed.
  `ADMIN_AUTH_ORIGIN` is the service's `https://<name>.onrender.com` origin.
- **Health check:** Render's health check path is `/api/health`, which does not
  touch SQL. Health probes therefore do not wake or bill the database.
- **Deployment:** Render auto-deploy is off. After a green `main` validation
  that selects Called Together, CI calls a Render deploy hook stored as the
  GitHub secret `RENDER_DEPLOY_HOOK_URL`. This keeps the existing deployment
  selection in charge.

## Consequences

- Expected cost is $0. The owner keeps a card on file for the pay-as-you-go
  subscription. The budget alert catches anything created outside the free offer.
- **Cold starts stack up.** Render sleeps after about 15 minutes idle (the next
  request waits 30–60 seconds), and the serverless database auto-pauses when
  idle (resuming takes up to about a minute). The pool's 15-second connect
  timeout can fail the first database-backed request after a quiet spell, which
  then shows the existing unavailable state. A8 keeps the existing connection
  budget. Azure starts resuming on the first connection and can return 40613
  until it finishes, generally within a minute. A short retry window can expire
  before resume, and waiting out the full resume would extend database-backed
  requests on top of Render cold starts. Retry the request after about a minute.
  See [Azure SQL auto-resume troubleshooting](https://learn.microsoft.com/azure/azure-sql/database/serverless-tier-auto-pause-resume?view=azuresql#troubleshooting-auto-resume-connectivity).
- If the free monthly compute (100,000 vCore-seconds) runs out, the database
  stays paused until the next month starts. The demo's public pages and
  `/api/health` keep working; database-backed pages show their unavailable
  state.
- A Postgres port stays possible later, but nothing in this design requires it.
- The managed-identity and Azure CLI paths stay unused but intact (ADR 0001).
- The owner's setup steps are in
  [`docs/ai/hosted-demo-setup.md`](../ai/hosted-demo-setup.md); TASKS A8
  implements the repository side.
