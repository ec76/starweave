import "server-only";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import type { EventEmitter } from "node:events";
import sql from "mssql";
import type { Connection as TediousConnection } from "tedious";
import { isAppServiceEnvironment, isHostedEnvironment } from "./hosting.ts";

export class SqlConfigurationError extends Error {
  constructor() {
    super("SQL connection settings are missing or invalid.");
    this.name = "SqlConfigurationError";
  }
}

type Env = Readonly<Record<string, string | undefined>>;
export type SqlAuthMode = "managed-identity" | "azure-cli" | "sql-password";
const sqlAuthModes: readonly SqlAuthMode[] = [
  "managed-identity",
  "azure-cli",
  "sql-password",
];
const loopbackHosts = new Set(["localhost", "127.0.0.1"]);

/** Defaults to managed identity in App Service and Azure CLI locally. */
export function sqlAuthMode(env: Env = process.env): SqlAuthMode {
  const inAppService = isAppServiceEnvironment(env);
  const selected = env.SQL_AUTH?.trim();
  if (!selected) {
    if (inAppService) return "managed-identity";
    if (isHostedEnvironment(env)) throw new SqlConfigurationError();
    return "azure-cli";
  }
  const mode = sqlAuthModes.find((candidate) => candidate === selected);
  // App Service keeps its passwordless system-assigned identity.
  if (!mode || (inAppService && mode !== "managed-identity"))
    throw new SqlConfigurationError();
  return mode;
}

function authentication(
  mode: SqlAuthMode,
  env: Env,
): NonNullable<sql.config["authentication"]> {
  if (mode === "sql-password") {
    const userName = env.SQL_USER?.trim();
    const password = env.SQL_PASSWORD;
    // Next expands `$NAME` in .env files, Node's --env-file does not, and Docker
    // Compose interpolates `$`; quotes, `#`, `\` and spaces also differ. Allow only
    // characters every loader reads identically so the app and operators agree.
    if (
      !userName ||
      userName.length > 128 ||
      !password ||
      !/^[A-Za-z0-9!@%*_.-]{12,128}$/.test(password)
    )
      throw new SqlConfigurationError();
    return { type: "default", options: { userName, password } };
  }
  // A direct credential avoids environment/client-secret fallback in Azure and
  // avoids accidentally trying managed identity on a developer's machine.
  const credential =
    mode === "managed-identity"
      ? new ManagedIdentityCredential()
      : new AzureCliCredential({ processTimeoutInMs: 10000 });
  return { type: "token-credential", options: { credential } };
}

function sqlPort(env: Env): number {
  const raw = env.SQL_PORT?.trim();
  if (!raw) return 1433;
  const port = Number(raw);
  if (!/^\d{1,5}$/.test(raw) || port < 1 || port > 65535)
    throw new SqlConfigurationError();
  return port;
}

/**
 * Trusting a self-signed certificate is limited to a local SQL login, because the
 * local SQL Server container cannot present a publicly trusted certificate.
 */
function trustServerCertificate(
  mode: SqlAuthMode,
  server: string,
  env: Env,
): boolean {
  const raw = env.SQL_TRUST_SERVER_CERTIFICATE?.trim();
  if (!raw || raw === "0") return false;
  if (
    raw !== "1" ||
    mode !== "sql-password" ||
    !loopbackHosts.has(server.toLowerCase())
  )
    throw new SqlConfigurationError();
  return true;
}

/**
 * Tedious follows a server's routing response to another host and reuses
 * `trustServerCertificate` for the new TLS handshake (tedious 20.3.8 reads the
 * option when that handshake starts, after emitting "rerouting"). Keep the
 * loopback-only policy for redirects: a non-loopback destination gets full
 * certificate validation, so a self-signed certificate there fails the connection.
 */
export function guardCertificateTrust(connection: TediousConnection): void {
  // Tedious emits "rerouting" but its typings declare no matching listener overload.
  const events: EventEmitter = connection;
  events.on("rerouting", () => {
    const destination = connection.routingData?.server?.toLowerCase();
    if (!destination || !loopbackHosts.has(destination))
      connection.config.options.trustServerCertificate = false;
  });
}

export function connectionConfig(env: Env = process.env): sql.config {
  const server = env.SQL_SERVER?.trim();
  const database = env.SQL_DATABASE?.trim();
  if (
    !server ||
    !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(server) ||
    !database ||
    database.length > 128 ||
    /[\x00-\x1f<>;]/.test(database)
  ) {
    throw new SqlConfigurationError();
  }
  const mode = sqlAuthMode(env);
  const trust = trustServerCertificate(mode, server, env);
  return {
    server,
    database,
    port: sqlPort(env),
    authentication: authentication(mode, env),
    // mssql calls this for each new pool connection before it can be redirected.
    ...(trust ? { beforeConnect: guardCertificateTrust } : {}),
    options: {
      encrypt: true,
      trustServerCertificate: trust,
      cancelTimeout: 5000,
      appName: "Called Together",
    },
    connectionTimeout: 15000,
    requestTimeout: 10000,
    pool: {
      min: 0,
      max: 3,
      idleTimeoutMillis: 30000,
      acquireTimeoutMillis: 20000,
      createTimeoutMillis: 20000,
      destroyTimeoutMillis: 5000,
    },
  };
}

export function createDatabase() {
  let pending: Promise<sql.ConnectionPool> | undefined;
  return {
    async getPool(): Promise<sql.ConnectionPool> {
      if (!pending) {
        const config = connectionConfig();
        const pool = new sql.ConnectionPool({
          ...config,
          beforeConnect(connection) {
            config.beforeConnect?.(connection);
            // Tedious retains the SQL number on the token, but drops it from
            // the login error that mssql wraps.
            let loginNumber: number | undefined;
            const captureNumber = (token: { number: number }) => {
              loginNumber = token.number;
            };
            connection.on("errorMessage", captureNumber);
            connection.prependOnceListener("connect", (error?: Error) => {
              connection.off("errorMessage", captureNumber);
              if (
                loginNumber === 40613 &&
                error &&
                "code" in error &&
                error.code === "ELOGIN"
              )
                Object.assign(error, { number: loginNumber });
            });
          },
        });
        const attempt = Promise.resolve()
          .then(() => pool.connect())
          .then(() => pool)
          .catch(async (error: unknown) => {
            if (pending === attempt) pending = undefined;
            await pool.close().catch(() => undefined);
            throw error;
          });
        pending = attempt;
        // Handle background pool errors without printing driver messages, which
        // can include connection details. A subsequent call creates a new pool.
        pool.on("error", () => {
          if (pending === attempt) pending = undefined;
          void pool.close().catch(() => undefined);
        });
      }
      return pending;
    },
    async close(): Promise<void> {
      const current = pending;
      pending = undefined;
      if (!current) return;
      const pool = await current.catch(() => undefined);
      if (pool) await pool.close();
    },
  };
}

// Reuse the pool across development module reloads. Creating this holder does
// not read SQL settings, instantiate credentials, or open a connection.
const state = globalThis as typeof globalThis & {
  calledTogetherDatabase?: ReturnType<typeof createDatabase>;
};
export const database = (state.calledTogetherDatabase ??= createDatabase());

export function sqlFailureMessage(error: unknown): string {
  if (error instanceof SqlConfigurationError)
    return "SQL verification failed: set valid SQL connection settings (see .env.example).";
  const code =
    error && typeof error === "object" && "code" in error
      ? error.code
      : undefined;
  if (code === "ETIMEOUT")
    return "SQL verification failed: connection or query timed out.";
  if (code === "ELOGIN")
    return "SQL verification failed: check the selected identity and its database access.";
  if (code === "ESOCKET")
    return "SQL verification failed: check network, firewall, and TLS connectivity.";
  return "SQL verification failed: check identity, network/firewall, and database access.";
}
