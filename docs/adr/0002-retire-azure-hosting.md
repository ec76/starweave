# ADR 0002: Retire Azure-hosted Called Together

Status: Accepted (2026-12-03)

## Context

ADR 0001 moved development off Azure but kept the Azure deployments running
until replacements were verified. On 2026-12-03 the Azure free credit expired:
the subscription became disabled and read-only, every `main` run failed at
`Deploy Called Together` (`ReadOnlyDisabledSubscription`), and Azure will
permanently delete the subscription's resources and data on 2027-01-01.

The `apps/web` replacement is live on Cloudflare (TASKS A5, verified
2026-12-03). The Called Together replacement, a hosted demo site (TASKS A7/A8),
is not designed yet.

## Decision

- Retire Azure-hosted Called Together now. There is no hosted Called Together
  environment until TASKS A8 delivers the demo site.
- Remove both Azure deployment jobs (Static Web Apps and App Service) from the
  Validate and Deploy workflow. Cloudflare is the only deployment target.
- The Azure SQL data is disposable development data. The owner chose not to
  back it up before deletion.
- Validation still builds and smoke-tests the Called Together standalone
  package, so A8 starts from a verified artifact.
- The `SQL_AUTH` managed-identity and Azure CLI paths stay in code, as ADR 0001
  provides, for a possible future paid Azure environment.

## Consequences

- `main` builds no longer depend on Azure; a failed run means a real problem.
- Called Together is reachable only locally until A8.
- The owner removes the Azure GitHub secret and variables and the Entra
  deployment app (TASKS A10). Azure removes the disabled subscription's
  resources on 2027-01-01 if they cannot be deleted sooner.
- The hosted demo design (TASKS A7) is recorded as ADR 0003.
