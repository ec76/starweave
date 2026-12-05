import { pathToFileURL } from "node:url";
import sql from "mssql";
import { isHostedEnvironment } from "../server/hosting.ts";
import { emailConfig } from "../server/admin/email-config.ts";
import { adminConfig } from "../server/admin/config.ts";
import { deliverAccountNotifications } from "../server/admin/notifications.ts";
import { database, connectionConfig } from "../server/database.js";
import { accountEmail, accountName } from "../domain/accounts.js";
class BootstrapDeliveryError extends Error {
  constructor() {
    super(
      "Initial pending administrator created, but notification delivery did not complete. Retry delivery with npm run auth:notify --workspace=called-together -- --run using the same env file.",
    );
  }
}

/** An argument problem; its message is safe to show the operator. */
class BootstrapArgumentError extends Error {}

export function bootstrapArguments(args: readonly string[]) {
  const usage = "Usage: --email address --name display-name [--apply]";
  const allowed = new Set(["--email", "--name", "--apply"]);
  const values = new Map<string, string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!allowed.has(arg) || values.has(arg))
      throw new BootstrapArgumentError(usage);
    if (arg === "--apply") values.set(arg, "true");
    else {
      const value = args[++i];
      if (!value || value.startsWith("--"))
        throw new BootstrapArgumentError(`Missing value for ${arg}. ${usage}`);
      // cmd.exe's escape character; argument quoting can leave it inside a
      // value, and it was found in a stored display name (#67).
      if (value.includes("^"))
        throw new BootstrapArgumentError(
          `${arg} contains "^", cmd.exe's escape character, which argument quoting can leave inside a value. Check the value and how it was quoted, then run again.`,
        );
      values.set(arg, value);
    }
  }
  const valid = <T>(arg: string, parse: () => T) => {
    try {
      return parse();
    } catch {
      throw new BootstrapArgumentError(`Invalid ${arg}. ${usage}`);
    }
  };
  return {
    email: valid("--email", () => accountEmail(values.get("--email"))),
    name: valid("--name", () => accountName(values.get("--name"))),
    apply: values.has("--apply"),
  };
}

/** What the CLI prints on failure: specific when safe, generic otherwise. */
export function bootstrapFailureMessage(error: unknown) {
  return error instanceof BootstrapDeliveryError ||
    error instanceof BootstrapArgumentError
    ? error.message
    : "Administrator bootstrap failed. Check arguments, identity, target, migrations and existing administrator state.";
}
export async function run(args: readonly string[]) {
  if (isHostedEnvironment())
    throw new Error(
      "Bootstrap requires an authorized local operator identity.",
    );
  const options = bootstrapArguments(args),
    target = connectionConfig();
  console.log(
    "Target server: " + target.server + "; database: " + target.database,
  );
  if (!options.apply) {
    console.log(
      "Dry-run: no SQL connection or account change. Add --apply to bootstrap explicitly.",
    );
    return;
  }
  adminConfig();
  const provider = emailConfig().provider === "mailpit" ? "Mailpit" : "Resend";
  try {
    await (
      await database.getPool()
    )
      .request()
      .input("Email", sql.NVarChar(254), options.email)
      .input("Name", sql.NVarChar(200), options.name)
      .execute("dbo.AuthBootstrapAdministrator");
    const delivered = await deliverAccountNotifications(
      undefined,
      options.email,
    ).catch(() => {
      throw new BootstrapDeliveryError();
    });
    if (delivered !== 1) throw new BootstrapDeliveryError();
    console.log(
      `Initial pending administrator created. Notification sent via ${provider}. Request setup within seven days.`,
    );
  } finally {
    await database.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run(process.argv.slice(2)).catch((error: unknown) => {
    console.error(bootstrapFailureMessage(error));
    process.exitCode = 1;
  });
