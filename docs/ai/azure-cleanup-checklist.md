# Azure cleanup checklist (TASKS A10)

Owner-run. The gate is met: A9 removed the Azure deployment jobs and
[ADR 0002](../adr/0002-retire-azure-hosting.md) retired Azure hosting.

Azure disabled `Azure subscription 1` when its free credit expired; it is
read-only and Azure deletes its resources and data on 2027-01-01.

1. ~~Back up data.~~ Skipped: the owner decided the Azure data is disposable
   (ADR 0002).
2. List what exists: `az account list -o table`, then for each subscription
   `az group list -o table` and `az resource list -o table`. Expect
   `rg-my-web-project` and `rg-called-together-dev`; note any SQL server in
   another group. The Static Web App `my-web-project` still accepted a
   deployment on 2026-12-03 at 17:02 UTC, after the Called Together resources
   were read-only, so it may belong to a different, still-active subscription.
3. In GitHub settings, delete the secret
   `AZURE_STATIC_WEB_APPS_API_TOKEN_VICTORIOUS_BUSH_002C17210` and the variables
   `CALLED_TOGETHER_AZURE_CLIENT_ID`, `_TENANT_ID`, `_SUBSCRIPTION_ID`. In Entra ID,
   delete the GitHub deployment app registration and its federated credential.
4. Delete resources: `az group delete -n <group>` for each group from step 2.
   In the disabled subscription this fails with `ReadOnlyDisabledSubscription`;
   leave those groups for Azure to delete on 2027-01-01. Delete any group in an
   active subscription, starting with `rg-my-web-project` if step 2 found it there.
5. In Cost Management, confirm the current period shows $0; check again next month.
   Do not upgrade the disabled subscription to pay-as-you-go.
