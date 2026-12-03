# Azure cleanup checklist (TASKS A10)

Owner-run, only after TASKS A9 is merged and the new sites work.

1. Back up data: in Azure Data Studio or SSMS, export the SQL database as a
   `.bacpac` (or `SqlPackage /a:Export`). Save the App Service settings straight
   to a private file outside the repository. The values may be secrets, so the
   command prints nothing to the terminal (PowerShell):

   ```powershell
   $backup = Join-Path $HOME "azure-backup"
   New-Item -ItemType Directory -Force $backup | Out-Null
   az webapp config appsettings list --name called-together-dev-ec76 --resource-group rg-called-together-dev --output json |
     Out-File -Encoding utf8 (Join-Path $backup "called-together-appsettings.json")
   ```

   Do not open or paste this file into an AI session.

2. List what exists: `az group list -o table` and `az resource list -o table`.
   Expect `rg-my-web-project` and `rg-called-together-dev`; note any SQL server
   in another group.
3. In GitHub settings, delete the secret
   `AZURE_STATIC_WEB_APPS_API_TOKEN_VICTORIOUS_BUSH_002C17210` and the variables
   `CALLED_TOGETHER_AZURE_CLIENT_ID`, `_TENANT_ID`, `_SUBSCRIPTION_ID`. In Entra ID,
   delete the GitHub deployment app registration and its federated credential.
4. Delete resources: `az group delete -n <group>` for each group from step 2.
5. In Cost Management, confirm the current period shows $0; check again next month.
