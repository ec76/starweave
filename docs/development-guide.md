# Starweave

Starweave is a generic Turborepo monorepo for independent applications, each
with its own pages and deployment. It includes two independent Next.js App Router
applications, Storybook, and shared Material UI components in `packages/ui`.

| Application            | Workspace         | Purpose                               | Development port |
| ---------------------- | ----------------- | ------------------------------------- | ---------------- |
| `apps/web`             | `web`             | Existing experimentation/test website | 3000             |
| `apps/called-together` | `called-together` | Called Together ministry website      | 3001             |
| `apps/storybook`       | `@repo/storybook` | Shared component catalog              | 6006             |

Both websites may use `@repo/ui`. Called Together keeps its ministry content,
components, and independent Material UI theme inside `apps/called-together`.
It contains a homepage and a request-time health endpoint, with a separate
App Service Linux deployment job in the existing workflow.

Repository: [ec76/starweave](https://github.com/ec76/starweave).

## Local setup

Use Node.js 24 (the repository supports `>=24`; CI selects 24) and npm 11.19.1 or
a later npm 11 (`devEngines.packageManager` is `^11.19.1`; CI pins 11.19.1, and
Render uses the npm bundled with Node 24). For a fresh clone:

```sh
git clone https://github.com/ec76/starweave.git
cd starweave
npm ci
```

Start both website development servers:

```sh
npm run dev
```

The test site is available at [http://localhost:3000](http://localhost:3000)
and Called Together at [http://localhost:3001](http://localhost:3001).
Start just one with `npm run dev:test` or `npm run dev:called-together`.
Start the component catalog separately with `npm run storybook`.

### Local SQL Server without Azure

Called Together's database features can run against SQL Server 2025 Developer
edition in Docker instead of Azure SQL
([ADR 0001](adr/0001-leave-azure-for-free-dev-hosting.md)). Requires Docker Desktop
with Docker Engine 28.0.0 or later (`docker version`): earlier engines could let
other machines on the same network segment reach ports published on `127.0.0.1`.

1. Create an ignored root `.env` containing `CALLED_TOGETHER_SQL_PASSWORD=<password>`.
   Use 12–128 characters from `A-Z a-z 0-9 ! @ % * _ . -`, with at least three of
   upper case, lower case, digits and symbols (SQL Server's rule). Avoid `$`, `#`,
   quotes and spaces: Next.js, Node's `--env-file` and Docker Compose interpret
   them differently, so the app and the operators would see different passwords.
   Called Together rejects SQL passwords outside this set. In
   `apps/called-together/.env.local`, set the local SQL and Mailpit values from
   `.env.example`. Set `SQL_PASSWORD` to the root `CALLED_TOGETHER_SQL_PASSWORD` value
   and generate a private
   `ADMIN_AUTH_SECRET` from 32 random bytes encoded as unpadded base64url.
   Generate it locally with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.
   Paste its output into `.env.local` without printing it elsewhere.
2. From the repository root, run
   `npm run db:setup:called-together -- --email you@example.invalid --name "You"`.
   Setup starts SQL Server and Mailpit, creates the database if needed, applies
   migrations, and bootstraps the first administrator. Omit both flags for
   database setup alone or when applying migrations to an initialized database.
3. Start the app with
   `npm run dev --workspace=called-together -- --experimental-https`. Follow the
   account setup flow at <https://localhost:3001/admin>. The setup page sends an
   8-digit code to Mailpit (<http://127.0.0.1:8025>). The
   [local email guide](../apps/called-together/docs/email-delivery.md)
   covers the development certificate and password setup.

This local SQL login password is the one exception to the "no passwords in
`.env.local`" rule in [Local operator verification](#local-operator-verification),
which applies to Azure SQL. It protects only a disposable container bound to
`127.0.0.1`; never reuse it elsewhere. Run
`npm run db:status:called-together` to check for pending migrations and confirm
the SQL connection reports `identity=SQL login`.

After setup, run `npm run db:runtime-permissions:called-together` to verify the
runtime permission contract. The command provisions `ct_runtime_local` with a
fresh password, runs the owner preflight and applies the grants as `sa`, then
runs status and rolled-back denial probes through actual runtime login
connections. It prints step names and verification flags and exits non-zero
if a check fails. The local app keeps using `sa`.

Outside Azure SQL Database, the owner template checks the runtime login's
server roles and permissions in the server catalog, because database-user
impersonation cannot see server scope. The runtime status script repeats that
check through the actual login, using `fn_my_permissions`, because
`HAS_PERMS_BY_NAME` returns `NULL` for server permissions of a plain SQL login.

`SQL_TRUST_SERVER_CERTIFICATE=1` is accepted only for `sql-password` on
`localhost` or `127.0.0.1`; App Service always uses its managed identity. If the
server redirects a trusting connection to any other host, that connection
validates the certificate normally (`guardCertificateTrust` in
`server/database.ts`). The `sa` login is for disposable local data only.

## Commands

Run these from the repository root:

```sh
npm run dev
npm run dev:test
npm run dev:called-together
npm run build
npm run build:called-together
npm run package:called-together
npm run verify:called-together
npm run lint
npm run check-types
npm run storybook
npm run build-storybook
npm run build:web
npm run format
npm run format:check
npm test
npm run test:watch
npm run test:coverage
npm run test:e2e
```

Storybook runs at [http://localhost:6006](http://localhost:6006). The static
build is written to `apps/storybook/storybook-static`.

`npm run build` builds both websites. Each can also build independently:
`npm run build:web` targets only `web` and its dependencies, while
`npm run build:called-together` targets only `called-together` and its dependencies.
Both transpile `@repo/ui`. The test website retains Next.js static export in
`apps/web/out`; serve that directory with a static file server for production preview.
Called Together uses Next.js standalone server output in
`apps/called-together/.next/standalone` and requires a Node.js server.
The Validate and Deploy workflow publishes `apps/web/out` and
`apps/heather-crews-ministry/out` to Cloudflare, subject
to the selective deployment decisions documented below. It also triggers the
Called Together demo build on Render when selection includes that application.

## Called Together: standalone server package

Called Together uses the standalone package on Render with Azure SQL as
specified in [ADR 0003](adr/0003-hosted-demo-on-render-and-azure-sql-free.md).
See the [owner setup guide](ai/hosted-demo-setup.md) for database and sign-in steps.

From the repository root, using Node.js 24 and npm 11.19.1:

```sh
npm ci
npm run package:called-together
npm run verify:called-together
```

Packaging first runs the filtered application build and its required workspace
dependencies. The Node.js packaging script then replaces only
`artifacts/called-together`, copying the full traced standalone tree without
flattening it. `outputFileTracingRoot` points to the monorepo root so dependencies
outside the app can be traced. The package includes runtime dependencies and hidden
Next.js files. Internal links are dereferenced for relocation; links outside the
source tree are rejected. Environment files, credential files such as `.npmrc`,
private-key files, and other applications are excluded. Keep secrets out of source,
public assets, and build-time JavaScript; copying filters cannot remove values
already embedded in compiled code.

The resulting layout is:

```text
artifacts/called-together/
  node_modules/                       # traced runtime dependencies
  apps/called-together/
    server.js                         # generated Next.js entry point
    package.json
    .next/                            # server build and manifests
      static/                         # copied browser JS/CSS assets
    public/                           # copied only when present
```

Additional traced workspace files retain their generated relative paths.
Generated artifacts are ignored by Git and Prettier. Do not deploy the repository,
the static `out` directory, or only the nested application directory: a host must
receive the **contents** of `artifacts/called-together`, including dotfiles and
`node_modules`, with this layout preserved. Build on Linux for a Linux host so any
native dependencies match the runtime, and run the prebuilt package without a
rebuild or runtime npm installation.

The startup command, run from the package root, is:

```sh
HOSTNAME=0.0.0.0 node apps/called-together/server.js
```

The generated server reads the host's `PORT` environment variable; do not hardcode
it in the startup command. Explicit `HOSTNAME=0.0.0.0` overrides the container
hostname and binds all interfaces. This follows the
[Next.js standalone server guidance](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).
For a manual local preview, change into `artifacts/called-together` and run:

```sh
HOSTNAME=0.0.0.0 PORT=3001 node apps/called-together/server.js
```

In PowerShell, set `$env:HOSTNAME = "0.0.0.0"` and `$env:PORT = "3001"`, then run
`node apps/called-together/server.js` from the artifact root. Stop with Ctrl+C.

`npm run verify:called-together` works on Windows and Linux. It copies the package
to a fresh OS temporary directory outside the checkout, checks that Next.js resolves
inside the copy, and starts the generated server with a clean environment,
`HOSTNAME=0.0.0.0`, and a temporary `PORT`. It checks the homepage, referenced
JavaScript and CSS (including response bytes), optional public assets, and repeated
`GET /api/health` responses. Health returns only `{"status":"ok"}` with `no-store`;
the route is forced dynamic and the verifier checks it is not prerendered.
It also checks uncached article API validation and generic 503 responses with no
SQL settings, and verifies both SQL operator modes fail safely before connecting.
The verifier stops the process and deletes its temporary directory on success or
failure. It does not rely on the checkout's `node_modules`. It is an HTTP smoke
test, not a browser hydration or visual test.

The Linux `Validate` job builds, packages, and smoke-tests Called Together using
the pinned Node/npm setup. Render builds the same package from the commit
specified by the deploy hook.

## Called Together: private Azure SQL connectivity

SQL connectivity lives in `apps/called-together/server/database.ts`, marked
`server-only`. Import it only from server code running in the Node.js runtime,
never Client Components or Edge code. The anonymous article APIs query only
`dbo.PublicArticles` through the server read model; the homepage and `/api/health`
remain independent of SQL. See the
[article API guide](../apps/called-together/database/published-articles.md). Importing
the module or building the app does not read SQL settings, authenticate, or open a connection.
CI requires no SQL settings, Azure credentials, or database access.

This section describes the Azure SQL path (`managed-identity` / `azure-cli`).
The development Azure SQL database was retired with its subscription
([ADR 0002](adr/0002-retire-azure-hosting.md)); the code path remains for a
future Azure environment ([ADR 0001](adr/0001-leave-azure-for-free-dev-hosting.md)).
For the local Docker container
(`SQL_AUTH=sql-password`), see
[Local SQL Server without Azure](#local-sql-server-without-azure).

On first use, the module reads `SQL_SERVER` and `SQL_DATABASE` from the server
environment. In App Service (`WEBSITE_INSTANCE_ID` / `WEBSITE_SITE_NAME`), it uses
a direct, system-assigned `ManagedIdentityCredential`, without a client ID or
client secret. Elsewhere, with `SQL_AUTH` unset, it uses `AzureCliCredential`
with a 10-second CLI process timeout. These credentials are supplied through Tedious's supported
[`token-credential` authentication](https://tediousjs.github.io/tedious/api-connection.html),
which requests a token for each new physical connection. The application does
not store a bearer token in the pool configuration; credential-library caching
respects token expiry.

Connections require TLS encryption with server certificate validation (the only
exception is an opted-in loopback SQL login, described in the local section). The
lazy pool has a maximum of 3 connections, minimum 0, and a 30-second idle timeout.
Connection and query timeouts are 15 and 10 seconds, pool acquisition/creation
timeouts are 20 seconds, and cancellation/destruction timeouts are 5 seconds.
Concurrent callers share initialization; failed initialization closes and clears
the failed pool so a later call can retry. The holder survives development module
reloads. Article handlers call the server read model only at request time. No
schema migrations, table creation or database grants run in request handlers.

### Editorial schema and manual migrations

Version-controlled editorial tables, revision/publication types, manual migration
commands and the opt-in disposable SQL verification procedure are documented in
[the Called Together database guide](../apps/called-together/database/README.md).
Migrations require an authorized developer identity and explicit `--apply`;
ordinary builds, startup and deployments never apply schema changes. The runtime
managed identity receives no schema-administration permissions.

### Local operator verification

Use Node.js 24 and npm 11.19.1. Copy `apps/called-together/.env.example` to
`apps/called-together/.env.local` and replace the placeholders. The example is
tracked; real environment files remain ignored. For Azure SQL, do not prefix SQL
settings with `NEXT_PUBLIC_`, put tokens/passwords in these files, or copy App
Service managed identity endpoint/header settings to a developer machine. (The
local Docker container uses a SQL login password instead; see
[Local SQL Server without Azure](#local-sql-server-without-azure).)

The retired development target used server
`sql-called-together-dev-ec76.database.windows.net` and database
`sqldb-called-together-dev` ([ADR 0002](adr/0002-retire-azure-hosting.md)).
For any Azure SQL database, log in to its Entra tenant with Azure CLI:

```sh
az login --tenant <sql-tenant-id>
az account set --subscription <development-subscription-id>
npm run verify:sql --workspace=called-together
```

Run npm from the repository root. It compiles the command and loads the app's
`.env.local` (existing environment values take precedence). The logged-in user
must already have an Entra database identity and permission to connect. Azure SQL
must permit the developer's current public outbound IP, and local networking must
allow SQL traffic on port 1433. Arrange firewall access with the database
operator; the repository adds no firewall rules or database permissions.

### Packaged SQL operator

Every Called Together build compiles the private operator and shared SQL module
into `build/sql`. Packaging explicitly traces the compiled operator with
`@vercel/nft` and adds its runtime dependencies to the existing standalone tree,
since no Next route references it. Turbo caches the compiled output. The existing
isolated artifact verifier checks local dependency resolution and invokes the
packaged command **without SQL settings**, requiring a sanitized configuration
failure before any network access. Existing homepage/assets/health checks remain
in place. Mocked SQL tests run through `npm test`; they do not call Azure or SQL.

### MSAL Node advisory review (2026-10-29)

**Verified installed dependency:** `npm explain @azure/msal-node` and `npm ls`
report `@azure/msal-node@6.0.1`. This is within the affected range
`>=5.0.0-beta.0 <7.1.0` for
[GHSA-xcx6-jx8p-x3h5](https://github.com/advisories/GHSA-xcx6-jx8p-x3h5).
The advisory concerns the authorization-code flow and `acquireTokenByCode`;
MSAL Node 7.1.0 and later contain the patch. The installed package remains
affected even though the configured SQL credential flows differ from that API.

The installed paths are:

```text
called-together -> @azure/identity@4.14.0 -> @azure/msal-node@6.0.1
called-together -> mssql@12.7.13 -> tedious@20.3.8
                -> @azure/identity@4.14.0 -> @azure/msal-node@6.0.1
```

`@types/mssql@12.3.0` also references the same deduplicated Tedious installation
as a development dependency. Removing that type dependency would not remove
either runtime path above.

**Verified update availability:** npm registry metadata on the review date shows
the installed parents are their current stable `latest` releases:

| Parent            | Stable version | Declared next dependency        |
| ----------------- | -------------- | ------------------------------- |
| `mssql`           | 12.7.13        | `tedious: ^19.2.2 \|\| ^20.0.0` |
| `tedious`         | 20.3.8         | `@azure/identity: ^4.13.1`      |
| `@azure/identity` | 4.14.0         | `@azure/msal-node: ^6.0.0`      |

MSAL Node's latest release is 7.1.2, but Azure Identity's declared `^6.0.0` range
excludes it; the newest published MSAL 6 release is the installed 6.0.1. The
available Azure Identity 4.15.0-beta.1 also declares `^6.0.0` and is a prerelease,
so it supplies no patched-parent option. No compatible supported parent update
was found. No dependencies were changed for this review, no `npm audit fix --force`
was run, and no MSAL major-version override is applied.

**Verified configured source paths:** `server/database.ts` explicitly selects
`ManagedIdentityCredential` in App Service or `AzureCliCredential` locally and
passes the credential through Tedious's `token-credential` authentication.
Installed Tedious calls `credential.getToken` on connection authentication.
Source inspection of both Azure Identity's ESM and CommonJS implementations shows:

- Managed identity **does use MSAL Node**: Azure Identity's
  `credentials/managedIdentityCredential/index.js` invokes
  `ManagedIdentityApplication.acquireToken`. In installed
  `@azure/msal-node/lib/msal-node.cjs`, that path uses
  `acquireTokenFromManagedIdentity` and `sendManagedIdentityTokenRequest`, reaching
  the selected managed identity endpoint. It does not route through
  `acquireTokenByCode` in the inspected path.
- `credentials/azureCliCredential.js` obtains tokens by executing
  `az account get-access-token`; this wrapper does not call the installed Node
  MSAL authorization-code API.
- The installed Azure Identity authorization-code path exists separately:
  `AuthorizationCodeCredential` calls `getTokenByAuthorizationCode` in
  `msal/nodeFlows/msalClient.js`, which calls `acquireTokenByCode`. Application
  source does not instantiate that credential or call those methods. There is
  no default credential chain falling back to that credential in our SQL module.

**Assessment and limits:** static source review found no route from our configured
SQL credential flows to the affected authorization-code API. This is narrower
than claiming the dependency is fixed or the entire application is proven
non-exploitable. Live App Service authentication was not exercised during this
review; the runtime identity environment is assumed to match its documented
configuration. Azure CLI's own installation, login flow, and dependencies were
not audited. Reassess if credentials, SDK versions, or authorization-code features
change. Follow up when a supported Azure Identity release permits patched MSAL,
then rerun dependency/audit inspection, SQL tests, builds, packaging, and isolated
artifact verification. Do not suppress the existing audit finding as resolved.

### MSAL reassessment for admin authentication (2026-11-05)

This supersedes the earlier "no compatible parent update" result above. The
registry now supplies Azure Identity 4.14.1, whose declared MSAL Node range is
`^7.1.0`. The lockfile now resolves MSAL Node 7.2.0 through both SQL SDK paths,
without a major-version override or prerelease parent. The earlier affected
6.0.1 installation has been removed; the advisory's patched boundary is 7.1.0.
SQL continues using the same direct managed-identity/Azure CLI credential paths.

Entra user sign-in is superseded by Administrator-created password accounts using
Better Auth, email-code setup/recovery, additive roles and immediately revocable sessions. Azure
managed identity for SQL and GitHub OIDC deployment are retained. See
[admin authentication architecture/setup](../apps/called-together/database/admin-auth.md)
for library/security evidence, operator bootstrap, immutable migrations,
development-only email preview, runtime permissions and verification results.
On November 11, 2026 the owner reported migrations 0001–0007 and targeted/full
application HTTP/SQL/Mailpit verification passed in `ct_password_auth_test`;
fixtures and append-only audit remain for review. Production authentication and
least-privilege runtime access remain unverified. No deployment-time migrations.
Resend is available as an explicitly selected server-only provider alongside local
Mailpit. The owner reported targeted hosted development verification on November
12: development authentication is enabled with delivery restricted to one approved
recipient. See [email configuration and verification scope](../apps/called-together/docs/email-delivery.md).
Custom-domain and broader-recipient rollout remain pending; both authentication
gates default closed without explicit configuration.
Public pages/API/health remain anonymous; builds and isolated artifacts require
no authentication credentials.

## Cloudflare deployment for apps/web

The test website deploys its static export to Cloudflare Workers static assets
([ADR 0001](adr/0001-leave-azure-for-free-dev-hosting.md)). It replaced Azure
Static Web Apps, retired in [ADR 0002](adr/0002-retire-azure-hosting.md).

| Setting       | Value                                        |
| ------------- | -------------------------------------------- |
| Worker        | `starweave-web`                              |
| Configuration | `apps/web/wrangler.jsonc`                    |
| Assets        | `./out` (relative to the configuration)      |
| Missing pages | `404-page` (serves the export's `404.html`)  |
| Site          | https://starweave-web.eric-crews.workers.dev |

The website uses Next.js `output: "export"` and retains
`transpilePackages: ["@repo/ui"]` for the shared Material UI components.
Build the deployable static site from the repository root:

```sh
npm run build:web
```

This runs the web build and required workspace dependencies through Turborepo,
without building Storybook. The entry point is `apps/web/out/index.html`.
Turborepo caches the workspace-relative `out/**` output; Git and Prettier
ignore generated `out` directories. The existing `npm run build` command also
produces the static export, so CI's website build validates this output mode.

The workflow builds on the GitHub runner, uploads `apps/web/out` as the
`web-static` artifact, and `Deploy Test to Cloudflare` publishes it without
rebuilding. That job copies only `wrangler.jsonc` and the export into an
isolated folder under `runner.temp`, so the pinned Wrangler (installed by
`cloudflare/wrangler-action`) never resolves the monorepo workspace.

The job reads two repository secrets and fails early, naming them, if either
is empty:

- `CLOUDFLARE_API_TOKEN`: an API token with **Workers Scripts: Edit**.
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID.

To rotate the token:

1. In the Cloudflare dashboard, open **My Profile > API Tokens**, then roll the
   token or create a new one with **Workers Scripts: Edit**.
2. In GitHub, open **Settings > Secrets and variables > Actions** and update
   `CLOUDFLARE_API_TOKEN`. Keep its value out of logs, documentation, source
   files, and chat.
3. Open **Actions > Validate and Deploy**, select the failed run on `main`, and
   choose **Re-run failed jobs**, or use **Run workflow** on `main` with
   `deploy_target` `test`. Token rotation does not require a commit.

To keep a file in the export from being published, list it in
`apps/web/public/.assetsignore`
([format](https://developers.cloudflare.com/workers/static-assets/binding/#ignoring-assets)).
Next.js copies `public/` into `apps/web/out`, the assets directory Wrangler reads;
do not edit `out/` directly, because every build regenerates it.

The current app has no static-export blockers: no request-time APIs, Server
Actions, dynamic routes, middleware, or server-dependent redirects. The shared
theme and components render at build time. There is no `next/image` usage, so
no image configuration is needed. If added later, use a custom image loader
or unoptimized images rather than the default server optimizer. Features
requiring a running Next.js server need a different hosting strategy; see
[Next.js static export limitations](https://nextjs.org/docs/app/guides/static-exports#unsupported-features).
For a production preview, serve `apps/web/out` with a static file server;
`npm run start --workspace=web` uses `next start` and does not serve exports.

## Formatting

Prettier is installed at the repository root with an exact version. All
workspaces use `.prettierrc.json`: Prettier defaults with LF line endings.
Generated dependencies, build output, caches, coverage, and `next-env.d.ts`
are excluded through `.prettierignore`.

```sh
npm run format
npm run format:check
```

`format` rewrites files; `format:check` reports differences without changing
files. Source, stories, tests, and GitHub workflows are all checked.
Prettier runs separately from ESLint; the shared ESLint configurations apply
`eslint-config-prettier` last to disable conflicting formatting rules while
preserving code-quality checks.

In VS Code, install the recommended **Prettier - Code formatter** extension
(`esbenp.prettier-vscode`) from the Extensions view's workspace recommendations.
Shared `.vscode` settings enable format on save, require a Prettier config,
and select Prettier for the project's supported languages.

## Cloudflare deployment for Pastoral Pointers

`apps/heather-crews-ministry` deploys the same way as `apps/web`, to its own
worker, with the same Cloudflare secrets.

| Setting       | Value                                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| Worker        | `pastoral-pointers`, at https://pastoralpointers.com (and its `workers.dev` address) |
| Configuration | `apps/heather-crews-ministry/wrangler.jsonc`                                         |
| Assets        | `./out`; `404-page`; `auto-trailing-slash` serves `watch.html` at `/watch`           |
| CI            | `pastoral-pointers-static` artifact, **Deploy Pastoral Pointers to Cloudflare**      |

Validate runs `npm run build:heather-crews-ministry` and
`npm run verify:heather-crews-ministry` before uploading the artifact. Force a
deployment with `deploy_target` `pastoral-pointers`.

The custom domains `pastoralpointers.com` and `www.pastoralpointers.com` are
attached to the worker in the Cloudflare dashboard (**Settings > Domains &
Routes**), not in `wrangler.jsonc`: the CI token has only **Workers Scripts:
Edit**. Don't add `routes` to the configuration without also giving the token
zone permissions. The domain is registered at Squarespace Domains with
Cloudflare name servers; mail stays on Google Workspace (MX, SPF and DKIM
records in Cloudflare DNS, DNS only).

### Pastoral Pointers operators

They live in `apps/heather-crews-ministry/operators/` and run with Node's type
stripping (no build step).

- `resize-photos.ts` writes each photo in `content/photos/` at the widths in
  `photos/photo-sizes.ts` to `public/photos/` (untracked), and copies photos
  marked `"download": true` unchanged. It runs automatically before `dev` and
  `build`, checks each image's recorded width and height, and keeps files
  newer than their source.
- `fetch-thumbnails.ts` self-hosts the still of every YouTube Recording, so
  pages load no images from YouTube. It runs after `resize-photos.ts`,
  downloads each `hqdefault.jpg` once into `.thumbnail-cache/` (untracked) and
  writes a 480 x 270 WebP to `public/thumbnails/` (untracked). A failed
  download only warns: that player shows the plain play panel and the page's
  preview uses the site's own photo. `verify:heather-crews-ministry` fails if
  an exported page references `i.ytimg.com` or `img.youtube.com`.
- `import-devotionals.ts` adds new videos from the Daily Devotional YouTube
  playlist as `content/devotionals/*.json`. Run it by hand on a maintainer's
  machine with `npm run import-devotionals:heather-crews-ministry`, then review
  and commit the new files. It needs no API key and skips videos already
  imported, so running it again only adds new ones.
- `make-clip.ts` cuts a Clip (see the app's `GLOSSARY.md`) for social media
  from a YouTube Recording, on a maintainer's machine only. It needs `ffmpeg` (with its `ffprobe`)
  and `yt-dlp` on the PATH (`winget install Gyan.FFmpeg yt-dlp.yt-dlp`).
  `npm run clip:heather-crews-ministry -- draft sermon <slug> <start> <end>`
  writes a definition from YouTube's automatic captions, and lists what
  must change before it renders (such as a length over 90 seconds or two
  captions that start together), to correct by hand
  (captions; framing as a fixed `crop`, a `follow` crop that glides between
  points, or `blur`; hook; the `closingQuote` for the card; `skips` to leave
  stretches out; and
  `"sourceFrameRate": 25` when YouTube repeated every sixth frame of a 25 fps
  stream, so the render drops the repeats);
  `npm run clip:heather-crews-ministry -- render <clip name>` renders a
  1080 x 1920 video with burned-in captions, an optional hook and a closing
  card of her quote, her name and the site, and prints the whole message's
  page for the post. End a Clip on a natural pause of a second or more. Sources, definitions, renders and the Outfit font stay in the
  untracked `.clips/` folder; nothing it makes is committed.

## Continuous integration

The workflow in `.github/workflows/validate-deploy.yml` runs on pushes to
`main`, pull requests targeting `main`, and manual runs. Its flow is
**Validate → Select deployments → selected Cloudflare and Render jobs**.

Work on a feature branch, push it, and open a pull request targeting `main`.
Wait for Validate and review to pass, then merge. The resulting push to `main`
runs Validate again; only after success do selected deployment jobs publish
the website artifact or request a Render build of the validated SHA. Check the
resulting deployment in the provider dashboard.

Validate uses Node.js 24 and npm 11.19.1, bootstrapped from `runner.temp`
before repository npm commands. It caches npm downloads using the root lockfile,
runs `npm ci`, formatting checks, lint, TypeScript checks, unit tests,
`npm run build:web`, `npm run package:called-together`,
`npm run verify:called-together`, `npm run build:heather-crews-ministry`,
`npm run verify:heather-crews-ministry`, the Storybook build, and the browser
smoke tests (`npm run test:e2e`, with Chromium cached by Playwright version).
Lint and TypeScript checks include both websites through their workspace scripts.
Each website builds independently, so the overlapping `npm run build` does not
run again. Validation verifies the test website's exported `index.html` and
smoke-tests Called Together's isolated standalone package on Linux.

Validate verifies `apps/web/out/index.html` and uploads the entire export,
including hidden files, as `web-static`. Deploy Test to Cloudflare requires
successful validation, downloads the artifact, and publishes it without
rebuilding (see [Cloudflare deployment for apps/web](#cloudflare-deployment-for-appsweb)).
Deploy Called Together Demo to Render sends a POST to the repository secret
`RENDER_DEPLOY_HOOK_URL` with the validated commit SHA. A successful job records
hook acceptance. After each hook run, check the requested commit in the Render
dashboard and confirm it deployed successfully, then check `/api/health`.
A failed Render build requires a new deployment request. See [Render deploy hooks](https://render.com/docs/deploy-hooks).
Only pushes to main and manual runs on main deploy. Pull requests validate
without accessing the deployment secrets or creating previews.

Validation and Cloudflare deployment have 20-minute timeouts. Selection and the
Render hook job have 5 minutes. The hook job uses no GitHub token permissions.
New runs cancel outdated runs for the same branch or pull request. Validation
needs no deployment or Turborepo remote cache credentials; only the Cloudflare
job reads the Cloudflare secrets and only the Render job reads its hook secret.
Only Select deployments has `actions: read`,
for baseline discovery; validation has no Actions history access.

View results under **Actions > Validate and Deploy**, or the pull request's
**Checks** tab. Manual runs are available through **Run workflow**. The jobs
are **Validate**, **Select deployments**, **Deploy Test to Cloudflare**,
**Deploy Pastoral Pointers to Cloudflare**, and
**Deploy Called Together Demo to Render**.
Branch protection should require Validate, not the deployment job, which is
intentionally skipped on pull requests.

### Automatic deployment selection and recovery

Validation always runs the existing checks, both application builds, Storybook,
Called Together packaging and isolated smoke tests, and the website artifact upload.
Selection optimizes deployment only. Pull requests and manual runs off `main`
never deploy; their selection job is skipped.

On a push to `main`, `scripts/select-deployments.mjs` uses GitHub Actions history
for this workflow to find each application's last **successful deployment job**.
The deployed applications are listed in `applications` in
`scripts/deployment-decisions.mjs`.
`web-cloudflare` uses workspace `web` and output `deploy-web-cloudflare`.
`called-together-render` uses workspace `called-together` and output
`deploy-called-together-render`. `pastoral-pointers-cloudflare` uses workspace
`heather-crews-ministry` and output `deploy-pastoral-pointers-cloudflare`.
Successes of the retired Azure jobs (`Deploy Test`, `Deploy`,
`Deploy Called Together`) are ignored. Overall run success is not used,
and skipped, cancelled, and failed deployment jobs do not advance a baseline.
Keep the deployment job names stable. For Render the job baseline marks hook
acceptance. If the subsequent build or deploy fails, fix it and force a new
Called Together deployment.

History enumeration paginates workflow runs and attempt-specific job lists, examines
all rerun attempts, and excludes the currently running attempt. Earlier attempts of
the same run remain eligible. The most recently completed successful deployment
job wins, including an old commit deployed by a later rerun. The API scan has a
90-second / 500-request budget; failed, incomplete, inaccessible, or exhausted
history falls back to deployment rather than assuming nothing changed.
The unfiltered run list avoids GitHub's filtered-search 1,000-result ceiling.
See GitHub's [run history](https://docs.github.com/en/rest/actions/workflow-runs)
and [attempt-specific job history](https://docs.github.com/en/rest/actions/workflow-jobs)
API documentation.

Selection checks out full Git history (`fetch-depth: 0`), verifies each baseline
is an ancestor of the current SHA, and compares the full `baseline..current`
range, including deleted and renamed paths. A missing/unreachable baseline or
unknown ancestry conservatively deploys that application. This preserves pending
changes after failed deployments: a subsequent documentation-only push still
retries the website whose application changes have not been successfully deployed.

The installed Turbo 2.11.10 supplies its actual package graph through a supported
`turbo query`, including development and transitive workspace dependencies. The
graph exported by Validate is used without installing dependencies in selection.
Git provides the per-application SHA ranges; explicit path classification prevents
Turbo's default documentation hashing from triggering unnecessary deployments.

| Change since the website's successful deployment                                                                                                          | Automatic result              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `apps/web` source/config/assets                                                                                                                           | Deploy                        |
| Workspace dependency of `web`, including transitive dependency                                                                                            | Deploy                        |
| Root lockfile, root configuration, workflow, selection logic, or uncertain input                                                                          | Deploy (conservative)         |
| `apps/called-together` or its packaging/smoke scripts only                                                                                                | Deploy Called Together only   |
| `apps/heather-crews-ministry` or `scripts/verify-heather-crews-ministry.mjs` only                                                                         | Deploy Pastoral Pointers only |
| Conventional documentation or Claude Code configuration (`.claude/`, `CLAUDE.md`) only, with no pending application changes                               | No deploy                     |
| Local developer scripts only (`scripts/local-database.mjs`, `scripts/local-runtime-permissions.mjs` and their tests), with no pending application changes | No deploy                     |
| Browser smoke tests only (`e2e/`, `playwright.config.ts`), with no pending application changes                                                            | No deploy                     |
| `apps/storybook` only, with no website dependency on it                                                                                                   | No deploy                     |

Documentation exclusions cover conventional README/changelog/contribution/license/
agent documents at root or workspace roots, their `docs/` directories, root text
documents, GitHub Markdown documentation, and Claude Code configuration
(`.claude/` and root `CLAUDE.md`). Markdown/MDX under app/source trees
and public assets remains an input. If application code or a build starts consuming
a file in an excluded documentation location, add its repository-relative path
or directory to `documentationBuildInputs` in `scripts/deployment-policy.json`.
Those explicit inputs override the documentation exclusion. The current websites
do not consume these conventional documentation files. Unknown paths and graph
failures deploy conservatively. No build task inputs or cache behavior are changed.

Each selection job writes baseline SHAs, explicit deployment booleans, and reasons
to its GitHub Actions job summary. A missing baseline on the first run deploys
that website even if the current changes are documentation only. Successfully
deployed SHAs are tracked entirely through job history; no checkpoint commits or
repository write permissions are required.

For recovery, open **Actions > Validate and Deploy > Run workflow**, select branch
`main`, and choose `deploy_target`:

- `auto` (default): compare against the last successful deployment baseline.
- `test`: force the test website deployment after full validation.
- `called-together`: force the Render hook after full validation.
- `pastoral-pointers`: force the Pastoral Pointers deployment after full validation.
- `both`: force every deployment job after full validation.

Manual forced choices override missing history and change selection, but do not
bypass validation or the main-branch restriction. Use them after an out-of-band
Cloudflare change, when deliberately redeploying unchanged code, or when recovering
from expired artifacts (run the whole workflow to regenerate them). **Re-run failed
jobs** can retry a failed deployment while its original artifacts remain available;
rerun attempts are included in future baseline discovery. Cloudflare authentication,
artifact handoff across GitHub jobs, and historical API access still require a
GitHub Actions run on `main` to verify.

Run the focused selection tests locally with:

```sh
node --test scripts/deployment-decisions.test.mjs
```

## Testing

Run unit and React component tests from the repository root:

```sh
npm test
npm run test:watch
npm run test:coverage
```

Tests live beside their components as `*.test.tsx` (or `*.test.ts` for
non-React units), starting with `packages/ui/src/content-card/content-card.test.tsx`.
The UI workspace uses Vitest with jsdom and automatic React JSX support from
its TypeScript configuration. Its setup loads jest-dom matchers and cleans up
React renders after every test.

Use `renderWithProviders` from `packages/ui/src/test/render-with-providers.tsx`
to render with the same Material UI theme/provider as the website and Storybook.
Prefer accessible queries; for interactive components, create
`const user = userEvent.setup()` using `@testing-library/user-event` and await
user actions. ContentCard has required title and description props, an optional
eyebrow, and no links or callbacks. Its tests cover rendering and prop updates.

Coverage prints a text summary and writes an HTML report. Open
`packages/ui/coverage/index.html` in your browser after `npm run test:coverage`.
Eligible untested source files are included; stories, tests, test helpers,
declaration files, export-only index files, configuration, and generated output
are excluded. Coverage reports are ignored by Git and cached by Turborepo.

Unit tests use their own `packages/ui/vitest.config.mts` and only discover
`src/**/*.test.{ts,tsx}`. They do not run Storybook stories or browser tests;
keep future Storybook browser tests in a separate configuration and task.
Turborepo caches one-shot test tasks and coverage, including changes in
dependent workspaces through the `test:inputs` transit task. Watch mode is
persistent and uncached. Add testing dependencies and scripts to each workspace
that starts using them.

On Windows PowerShell with script execution disabled, use `npm.cmd` in place
of `npm`.

### Browser smoke tests

`npm run test:e2e` runs Playwright (Chromium only) against the built static
exports. Build them first, and install the browser once:

```sh
npm run build:web
npm run build:heather-crews-ministry
npx playwright install chromium
npm run test:e2e
```

`playwright.config.ts` serves `apps/web/out` on port 4173 and
`apps/heather-crews-ministry/out` on port 4174 with `e2e/serve-export.mjs`,
which answers like Cloudflare (`/about` finds `about.html`; a missing page
gets `404.html` with status 404) and never serves a file outside the export
folder (`node --test e2e/serve-export.test.mjs`). Each site runs as a phone (390 px) and a
desktop (1280 px) project, such as `pastoral-pointers-phone`; pick one with
`npm run test:e2e -- --project=web-desktop`.

- Every test imports `test` from `e2e/fixtures.ts`. Its automatic fixtures
  answer requests to other sites with an empty response, so the whole run
  works offline, and fail the test on a console error, a page error (which
  is how React reports a hydration mismatch in a production build) or an HTTP
  error response (status 400 or more), during page loads and clicks alike. A
  request that fails with no response, such as a prefetch Next.js cancels on
  navigation, is not counted.
- `e2e/smoke.spec.ts` (both sites) visits every page in `sitemap.xml`. On
  desktop projects (`checkLinks` in the config) it also checks that every
  internal link in the exported HTML leads to a page; links to the production
  origin the sitemap names count as internal and are checked against the
  export (`e2e/site-links.ts`, unit-tested by
  `node --test e2e/site-links.test.ts`). Page links must return HTML;
  links marked `download` (such as the invite page's headshot) need only exist. A new site needs an `app/sitemap.ts`
  listing every page.
- `e2e/pastoral-pointers.spec.ts` checks behaviour jsdom cannot: the Quote
  band rotating and pausing (with Playwright's fake clock) and Watch
  "Show all".

There are no screenshot comparisons: fonts render differently on Windows and
Linux. A failed run leaves a trace in `test-results/`; open it with
`npx playwright show-trace <path>/trace.zip`. Validate runs the suite after the
builds and uploads `test-results/` as `playwright-traces` when it fails.

A Windows export writes Next.js prefetch files as `__next.about/__PAGE__.txt`
where a Linux export (what Cloudflare serves) writes
`__next.about.__PAGE__.txt`; the test server accepts both.

## Where to add code

Shared header/footer usage, link adapters, and accessibility behavior are documented
in [packages/ui/README.md](../packages/ui/README.md). Called Together supplies its
own navigation and copyright in `apps/called-together/app/site-layout.tsx`.

- Add experimentation/test pages, layouts, and app-specific UI in `apps/web/app`.
- Add ministry pages, content, components, and theme in `apps/called-together/app`.
- Add Pastoral Pointers pages in `apps/heather-crews-ministry/app`, content JSON in
  `content/<kind>/`, its schema and queries in `catalogue/`, and UI in `components/`.
- Add reusable React components, the shared Material UI theme, and its provider
  in `packages/ui/src`.
- Add component stories beside their components in `packages/ui/src` using the
  `*.stories.tsx` naming pattern. For example, copy the structure of
  `packages/ui/src/content-card/content-card.stories.tsx`, define story args for the
  component's props, and add the `autodocs` tag to enable generated docs and
  interactive controls.
- Storybook's Vite configuration and preview decorators live in
  `apps/storybook/.storybook`.
- Shared ESLint and TypeScript configurations live in
  `packages/eslint-config` and `packages/typescript-config`.
