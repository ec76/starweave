# Anonymous published-article reads

`GET /api/articles` and `GET /api/articles/[slug]` are anonymous, read-only Node.js
route handlers. The application reuses the existing server-only lazy SQL pool:
Azure CLI developer credentials locally, system-assigned managed identity in App
Service. Only `dbo.PublicArticles` is queried, with explicit column projections.
SQL never runs during build/import, and homepage/health behavior remains independent
of SQL. There are no write endpoints, authentication flows or seeds. Public
server-rendered listing/summary pages are described below.

These are public endpoints, not permission checks for internal editorial data.
No browser SQL credentials, client secrets or public environment variables are
introduced. CORS is not authorization; no CORS restriction is used as an access
control. Public publication filtering is owned by the existing approved-revision,
non-archived SQL view. Application SQL has no base-table fallback.

## Request and response contract

Both routes are forced dynamic and all their JSON responses (including errors)
carry `Cache-Control: no-store`. There is no application result cache. The next
request queries the current view; publication changes between separate pagination
requests can shift offset pages. A stable snapshot/cursor is not provided.

The list accepts only `page` and `pageSize`, each at most once:

| Parameter  | Default | Allowed                                   |
| ---------- | ------- | ----------------------------------------- |
| `page`     | 1       | Canonical decimal integer 1 through 10000 |
| `pageSize` | 20      | Canonical decimal integer 1 through 50    |

Empty values, signs, leading zeros, fractions, exponent notation, unknown or
repeated parameters are rejected with HTTP 400. SQL uses typed `Int` parameters
for offset and fetch size, with at most 51 rows fetched and 50 returned. Ordering
is `PublishedAt DESC, ArticleId ASC`, so equal publication timestamps have a
unique deterministic tie-breaker. There is no unbounded total-count query.
`hasMore` indicates a fetched lookahead row; navigation is still subject to the
maximum page bound.

```json
{
  "items": [],
  "pagination": { "page": 1, "pageSize": 20, "hasMore": false }
}
```

Each list item is an explicit `PublishedArticleSummaryDto`: `id`, `slug`,
`language`, `title`, `summary`, UTC ISO `firstPublishedAt` and `publishedAt`, nullable
`sharingImageUrl`/`sharingImageAlt`, and a public `author` object with `id`, `slug`,
`displayName`, nullable `biography`, `photoUrl`, `photoAlt` and `affiliation`.
**Article body is neither selected from SQL nor returned by the list.**

Detail accepts no query parameters. Its decoded slug must match the existing
lowercase ASCII, single-hyphen-separated domain rule, maximum 160 characters.
It binds the slug as `VarChar(160)` rather than interpolating it into SQL.
The response is the same public summary object plus nullable `seoDescription`
and `body: { version: 1, format: "called-together.rich-text", content: {...} }`.
The stored body must parse and pass the domain envelope validator; unknown
root-envelope fields are omitted. No editor structure/HTML safety claim is made.
Future rendering must handle the body as untrusted structured content.

DTO mapping is an explicit allowlist. Actor identities, reviewer details, review
comments, submission state, rowversion, unpublished revisions and arbitrary SQL
row fields are not returned. A revision ID/number is not needed by this initial
public API contract.

| Result                                                           | HTTP | JSON                                                             |
| ---------------------------------------------------------------- | ---- | ---------------------------------------------------------------- |
| Valid list, including an empty database                          | 200  | `{ "items": [...], "pagination": {...} }`                        |
| Selected approved article found                                  | 200  | Public detail DTO                                                |
| Invalid query/slug                                               | 400  | `{ "error": "Invalid article request." }`                        |
| Missing, unpublished or archived detail                          | 404  | `{ "error": "Article not found." }`                              |
| SQL/configuration/permission failure or unusable stored envelope | 503  | `{ "error": "Published articles are temporarily unavailable." }` |

Driver messages, server configuration, tokens and stored content are not logged
by the handlers or reflected in error responses. Invalid requests are rejected
before acquiring the pool. Permission failures are not disguised as an empty list
or 404; they return 503. The SQL pool remains reusable across requests.

## Owner-granted permission and current verification status

The project owner reports **manually granting SELECT on `dbo.PublicArticles` to
`[called-together-dev-ec76]` in `sqldb-called-together-dev`**. The coding agent did
not run that grant, alter applied migrations, change runtime roles or connect to
live SQL. Do not grant broad schema-admin/db_owner privileges or base-table reads
for these endpoints.

### Owner-reported live verification: November 5, 2026

The project owner manually reported these live checks; the coding agent did not
perform them:

- The packaged operator ran inside the App Service application container.
- PublicArticles SELECT verification succeeded.
- The deployed API returned:

  ```json
  { "items": [], "pagination": { "page": 1, "pageSize": 20, "hasMore": false } }
  ```

- An initial operator timeout was followed by a successful retry. The cause of
  that timeout was not established.

This verifies the reported view access and empty-list API result, not populated
article detail, the new HTML pages, timeout root cause, or future write workflows.
Those checks remain separate. The instructions below are repeatable manual steps;
no live SQL connections or permission changes are part of the listing-page work.

## Local developer verification (contacts SQL only when you run these steps)

From the repository root in a local PowerShell session, use Node.js 24/npm
11.19.1 and the existing authorized Entra developer account/network access:

```powershell
az login --tenant '<sql-tenant-id>'
az account set --subscription '<development-subscription-id>'
$env:SQL_SERVER = 'sql-called-together-dev-ec76.database.windows.net'
$env:SQL_DATABASE = 'sqldb-called-together-dev'
npm.cmd run verify:public-articles --workspace=called-together
```

Expected exit 0 and:

```text
PublicArticles SELECT verification succeeded (zero rows is valid).
```

This extends the existing packaged `verify-sql.js` operator with
`--public-articles`. It selects TOP (1) with all API-required public columns, logs
neither rows/content nor tokens, accepts zero rows, and closes its pool on success
or failure. Default `verify:sql` still runs `SELECT 1` only; that check does not
establish view permissions. Local verification uses Azure CLI identity and **does
not verify the deployed managed identity**.

Start the app from that same configured terminal:

```powershell
npm.cmd run dev:called-together
```

In another local terminal:

```powershell
curl.exe -i 'http://localhost:3001/api/articles?page=1&pageSize=20'
curl.exe -i 'http://localhost:3001/api/articles/not-a-published-article'
curl.exe -i 'http://localhost:3001/api/articles?page=0'
curl.exe -i 'http://localhost:3001/api/health'
```

With the development view empty, expect respectively 200 with the empty-list
JSON above, 404, 400, and health 200. All article responses must contain
`Cache-Control: no-store`. A valid list returning 503 is a failed SQL/configuration/
permission check, not the expected empty-database result. When real approved
content exists, verify a known slug returns its public detail and remains absent
from the list body payload; do not seed fake content to complete this step.

## Local build/package verification (no Azure access)

```powershell
npm.cmd run format
npm.cmd run format:check
npm.cmd run lint
npm.cmd run check-types
npm.cmd test
node --test scripts/deployment-decisions.test.mjs
npm.cmd run build:web
npm.cmd run build-storybook
npm.cmd run package:called-together
npm.cmd run verify:called-together
```

Builds do not fetch SQL. The isolated verifier starts the standalone server with
no SQL settings/credentials, checks repeated health and homepage/assets, and
asserts article requests return sanitized no-store 503s while invalid requests
return 400. It checks article routes are not prerendered and both operator modes
fail safely with configuration errors before network access. Unit tests mock the
SQL boundary and cover successful lists/details, public DTOs, paging, validation,
404, content-envelope failures and database unavailability without Azure.

## Deployment and live verification

Called Together has no hosted environment: its Azure App Service and SQL
database were retired ([ADR 0002](../../../docs/adr/0002-retire-azure-hosting.md)),
so the earlier App Service deployment and managed-identity live checks no longer
apply. Live verification of these endpoints waits for the hosted demo site
(TASKS A7/A8). Until then, use the local developer verification above.

## Public server-rendered article pages

`/articles` calls the existing published-article service directly on the server;
it does not make an HTTP request back to its own API. It reuses ResourceCard,
the existing theme/layout/header/footer and the same bounded `page`/`pageSize`
query model. Dates use the article's UTC timestamp, formatted in English; the
language label is English or Español. Previous/Next are ordinary, accessible
anchors preserving non-default pageSize, and disabled directions are nonfocusable
text. Next is omitted at the maximum allowed page even if lookahead finds more.

The first empty page welcomes readers with **Articles are coming soon.** A later
empty page provides Previous navigation rather than claiming the entire collection
is empty. SQL failure renders **Articles are temporarily unavailable.**, never
the empty state, and receives noindex metadata. Invalid query parameters use the
page's 404 boundary without querying SQL (the JSON API retains its existing 400
contract). Unavailable HTML pages currently return 200 with a distinct unavailable
state and noindex; they do not claim a 503 page response. The API continues to
return generic 503s for database failures.

No public detail page existed before this change. The minimal `/articles/[slug]`
route uses the same service and server-renders only title, summary, author,
language and first/current publication dates. Missing/unpublished articles return
Next.js notFound/HTTP 404. Database failure renders the separate unavailable
state. **Rich-text body rendering remains pending**: neither raw BodyJson nor
its parsed body is displayed or passed into the presentation model, and the page
states that full article text is not available there yet. No editor/rendering
library, data seed or schema/permission change is introduced.

Both pages are forced dynamic/no-store; React's request-scoped cache only
coalesces metadata/page reads during one render, not across requests. No route
fetches SQL during build or affects homepage/health readiness. The server model
owns validation, URL math, DTO mapping, language/date labels and metadata;
presentational views contain no database calls. Storybook examples are fictional
view-model data only and never create articles or seeds.

Configure optional **server-side** `SITE_ORIGIN` to the site's absolute HTTP(S)
origin (for example `https://your-approved-host.example`, with no path, query,
credentials or fragment). Only a valid configured origin emits canonical URLs;
no origin is inferred from request headers, localhost or the Azure hostname.
Pagination canonicals retain meaningful page/pageSize parameters. Without this
setting, titles/descriptions still render and canonicals are omitted. Do not
add an invented production origin to source. Metadata is app-owned; ResourceCard
adds neither metadata nor JSON-LD.

After normal review/deployment, manually check `/articles`, query pagination,
invalid options and a known published/unpublished slug. The new HTML pages have
not been verified live by the coding agent. With no SQL settings, the isolated
artifact test verifies the unavailable HTML state, no-store, omitted canonicals,
real 404s for invalid page URLs and independent homepage/health. Unit tests mock
the service for empty/populated/missing outcomes; they never connect to Azure.
