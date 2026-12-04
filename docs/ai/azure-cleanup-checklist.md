# Azure cleanup checklist (TASKS A10)

Owner-run. Gate met 2026-12-03: A9 (PR #42) merged and the resulting `main` run
of Validate and Deploy was green with Deploy Test to Cloudflare as its only
deployment job.
Decision: [ADR 0002](../adr/0002-retire-azure-hosting.md).

Azure disabled `Azure subscription 1` when its free credit expired; it is
read-only and Azure deletes its resources and data on 2027-01-01.

The Starweave resource groups, all in that subscription in `centralus`:

| Resource group              | Held                                                                                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rg-my-web-project`         | Static Web App `my-web-project`                                                                                                                       |
| `rg-called-together-dev`    | App Service plan `asp-called-together-dev`                                                                                                            |
|                             | App Service `called-together-dev-ec76`                                                                                                                |
|                             | SQL server `sql-called-together-dev-ec76`                                                                                                             |
|                             | Databases `sqldb-called-together-dev`, `ct_editorial_migration_test`, `ct_bootstrap_migration_test`, `ct_email_auth_test` and `ct_password_auth_test` |
|                             | Email Communication Service `email-called-together-dev` with its AzureManagedDomain                                                                   |
|                             | Communication Service `acs-called-together-dev`                                                                                                       |
| `email-called-together-dev` | Nothing (empty)                                                                                                                                       |

1. ~~Back up data.~~ Skipped: the owner decided the Azure data is disposable
   (ADR 0002).
2. ~~Find the groups and their subscriptions.~~ Done 2026-12-03:
   `Azure subscription 1` is the only subscription, and it is **Disabled**; no
   other subscription is enabled. It holds exactly the three groups in the table,
   with the contents listed. The Static Web App is in this disabled subscription
   too, not in a different, active one.
3. ~~In GitHub settings, delete the secret
   `AZURE_STATIC_WEB_APPS_API_TOKEN_VICTORIOUS_BUSH_002C17210` and the variables
   `CALLED_TOGETHER_AZURE_CLIENT_ID`, `_TENANT_ID`, `_SUBSCRIPTION_ID`.~~ Done.
   In Entra ID, delete both app registrations:
   - ~~`github-starweave-called-together-dev`, the GitHub deployment app, with
     its federated credential.~~ Done 2026-12-03.
   - ~~`called-together-dev-admin`, the old admin sign-in app, with its client
     secret `called-together-dev-local`.~~ Done 2026-12-03. Nothing used it:
     admin login is now Better Auth password accounts with email codes
     (development guide, "MSAL reassessment for admin authentication"), no
     tracked file referenced the app, and the Cloudflare deploy serves only the
     `apps/web` static export. The local `.env*` files held no copy of its
     client ID or secret.
4. Nothing to run. The subscription is disabled, so `az group delete` fails with
   `ReadOnlyDisabledSubscription`; Azure deletes all three groups on 2027-01-01.
5. ~~In Cost Management, confirm the current period shows $0.~~ Done 2026-12-04:
   cost analysis showed $0. Do not upgrade the disabled subscription to pay-as-you-go.
