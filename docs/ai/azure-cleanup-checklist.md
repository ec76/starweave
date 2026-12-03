# Azure cleanup checklist (TASKS A10)

Owner-run. **Start only after** A9 (PR #42) has merged **and** the resulting
`main` run of Validate and Deploy is green with Deploy Test to Cloudflare as its
only deployment job. Until then, `main` still references the Azure credentials.
Decision: [ADR 0002](../adr/0002-retire-azure-hosting.md).

Azure disabled `Azure subscription 1` when its free credit expired; it is
read-only and Azure deletes its resources and data on 2027-01-01.

Delete **only** these Starweave resource groups, never anything else step 2 lists:

| Resource group           | Held                                           |
| ------------------------ | ---------------------------------------------- |
| `rg-my-web-project`      | Static Web App `my-web-project`                |
| `rg-called-together-dev` | App Service `called-together-dev-ec76` and SQL |

1. ~~Back up data.~~ Skipped: the owner decided the Azure data is disposable
   (ADR 0002).
2. Find the two groups and their subscriptions: `az account list -o table`,
   then for each subscription
   `az group list --subscription <subscription-id> -o table`. For each
   Starweave group found, list its contents with
   `az resource list --subscription <subscription-id> -g <group> -o table` and
   confirm it holds only the resources in the table. If the Called Together SQL
   server lives in another group, note it, but delete that group only if it holds
   nothing else. The Static Web App still accepted a deployment on 2026-12-03 at
   17:02 UTC, after the Called Together resources were read-only, so it may be in
   a different, still-active subscription.
3. In GitHub settings, delete the secret
   `AZURE_STATIC_WEB_APPS_API_TOKEN_VICTORIOUS_BUSH_002C17210` and the variables
   `CALLED_TOGETHER_AZURE_CLIENT_ID`, `_TENANT_ID`, `_SUBSCRIPTION_ID`. In Entra ID,
   delete the GitHub deployment app registration and its federated credential.
4. Delete each confirmed group in the subscription where step 2 found it:
   `az group delete --subscription <subscription-id> -n <group>`. In the disabled
   subscription this fails with `ReadOnlyDisabledSubscription`; leave it for
   Azure to delete on 2027-01-01.
5. In Cost Management, confirm the current period shows $0; check again next month.
   Do not upgrade the disabled subscription to pay-as-you-go.
