# Hosted demo setup (owner, TASKS A8)

Owner-run cloud setup for [ADR 0003](../adr/0003-hosted-demo-on-render-and-azure-sql-free.md):
a Render free web service with an Azure SQL free-offer database. Do parts 1 and 2
in the Azure and Render consoles, with a chat assistant if you like (prompt
below). Part 3 runs from this repository after the A8 PR merges.

Never paste a password, API key, deploy hook URL or connection string into a chat,
a PR or a log. Keep them in your password manager and in Render's secret
environment variables.

## Part 1: Azure

- [ ] New pay-as-you-go subscription (card on file, expected charge $0).
- [ ] Budget of $1 a month on the subscription, with an email alert.
- [ ] Resource group and logical SQL server in East US, with **SQL
      authentication enabled** (not Entra-only) and a server admin login.
- [ ] One database using the **free offer**, with the free-limit behavior set to
      **auto-pause until next month**.
- [ ] Firewall: Render's outbound ranges for its Virginia region if Render lists
      them, otherwise all IPv4 addresses. "Allow Azure services" off.
- [ ] Contained runtime user in the database (not in `master`), run as the server
      admin, with a password you generate (statement below).

```sql
CREATE USER ct_runtime WITH PASSWORD = '<generated, see rules below>';
```

Grants come later (part 3), after migrations create the objects.

Password rules for both SQL passwords: 12–128 characters from
`A-Z a-z 0-9 ! @ % * _ . -` only. No `$`, `#`, quotes or spaces.

## Part 2: Render

- [ ] Free web service from `ec76/starweave`, region **Virginia**, runtime Node,
      **auto-deploy off**.
  - Build command: `npm ci && npm run package:called-together`
  - Start command: `cd artifacts/called-together && HOSTNAME=0.0.0.0 node apps/called-together/server.js`
  - Health check path: `/api/health`
- [ ] Environment variables (secret values marked):

  | Name                             | Value                               |
  | -------------------------------- | ----------------------------------- |
  | `NODE_VERSION`                   | `24`                                |
  | `SQL_SERVER`                     | `<server>.database.windows.net`     |
  | `SQL_DATABASE`                   | the database name                   |
  | `SQL_AUTH`                       | `sql-password`                      |
  | `SQL_USER`                       | `ct_runtime`                        |
  | `SQL_PASSWORD`                   | secret: the runtime user's password |
  | `ADMIN_AUTH_ORIGIN`              | `https://<service>.onrender.com`    |
  | `ADMIN_AUTH_SECRET`              | secret: new value (command below)   |
  | `AUTH_EMAIL_DELIVERY`            | `resend`                            |
  | `RESEND_API_KEY`                 | secret                              |
  | `AUTH_EMAIL_FROM_ADDRESS`        | `onboarding@resend.dev`             |
  | `AUTH_EMAIL_FROM_NAME`           | `Called Together`                   |
  | `AUTH_EMAIL_RECIPIENT_ALLOWLIST` | your Resend account email           |
  | `ADMIN_AUTH_ENABLED`             | `0` (until part 3 is done)          |
  | `ADMIN_AUTH_OWNER_VERIFIED`      | `0` (until part 3 is done)          |

  Generate `ADMIN_AUTH_SECRET` locally:
  `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`

- [ ] Manual deploy; `https://<service>.onrender.com/api/health` returns
      `{"status":"ok"}` and the homepage loads.
- [ ] Copy the service's deploy hook URL into the GitHub secret
      `RENDER_DEPLOY_HOOK_URL` (secret; never in a chat).

## Part 3: database and sign-in (after the A8 PR)

A8 documents the exact commands. In outline, from your machine as the server
admin: run migrations, apply `password-runtime-permissions.sql` to `ct_runtime`
and check its postcheck, bootstrap the administrator, then set
`ADMIN_AUTH_ENABLED=1` and `ADMIN_AUTH_OWNER_VERIFIED=1` in Render and verify
setup, sign-in and sign-out.

## Prompt for a chat assistant

Paste this into Claude or ChatGPT. It contains no secrets; keep it that way when
you answer the assistant's questions.

```text
Act as a careful cloud setup guide. I'm setting up a free demo of a Next.js app
(standalone Node 24 server) on Render's free web service, with its database on
Azure SQL Database using the free offer. Walk me through it one step at a time
in the Azure portal and the Render dashboard, waiting for me to confirm each step
before moving on. Tell me exactly which screen, field and value to use, and warn
me before any step that could cost money.

Hard requirements:
1. I must pay $0. I'll create a new pay-as-you-go Azure subscription (my old
   free trial is used up). Set a $1/month budget with an email alert first.
2. Azure SQL: one logical server in East US with SQL authentication enabled (not
   Microsoft Entra-only), and one database created through the "free offer"
   (General Purpose serverless). The free-limit behavior must be "Auto-pause the
   database until next month", never "Continue using database for additional
   charges". Show me where to confirm the free offer is applied before I click
   Create.
3. Firewall: Render's free tier has no dedicated outbound IP. Help me check
   whether Render shows outbound IP ranges for my service's region (Virginia);
   if it does, allow only those, otherwise allow all IPv4 addresses. Keep "Allow
   Azure services and resources to access this server" off. TLS stays required.
4. Inside the app database (not master), as the server admin, I'll create a
   contained user: CREATE USER ct_runtime WITH PASSWORD = '...'. Do not grant it
   any roles; my repository applies its permissions later. Show me how to run
   this in the portal's Query editor.
5. Passwords (server admin and ct_runtime): 12-128 characters, only
   A-Z a-z 0-9 ! @ % * _ . -  (no $, #, quotes or spaces). Tell me to generate
   them in my password manager; never ask me to paste them to you.
6. Render: a free web service from my GitHub repository, region Virginia, Node
   runtime, auto-deploy OFF, health check path /api/health. Build command:
   npm ci && npm run package:called-together
   Start command:
   cd artifacts/called-together && HOSTNAME=0.0.0.0 node apps/called-together/server.js
   Environment variables (I'll enter the values myself; mark which must be
   secret): NODE_VERSION=24, SQL_SERVER, SQL_DATABASE, SQL_AUTH=sql-password,
   SQL_USER=ct_runtime, SQL_PASSWORD, ADMIN_AUTH_ORIGIN (my onrender.com URL with
   https), ADMIN_AUTH_SECRET, AUTH_EMAIL_DELIVERY=resend, RESEND_API_KEY,
   AUTH_EMAIL_FROM_ADDRESS, AUTH_EMAIL_FROM_NAME, AUTH_EMAIL_RECIPIENT_ALLOWLIST,
   ADMIN_AUTH_ENABLED=0, ADMIN_AUTH_OWNER_VERIFIED=0.
7. After a manual deploy, help me confirm /api/health returns {"status":"ok"}.
   Then show me where to find the Render deploy hook URL and how to save it as
   the GitHub Actions repository secret RENDER_DEPLOY_HOOK_URL. It is a secret:
   don't ask me to paste it.

Do not run database migrations or create tables; my repository does that later.
If the portal looks different from what you expect, ask me what I see instead of
guessing. At the end, give me a checklist of what I created (names and regions
only, no secrets).
```
