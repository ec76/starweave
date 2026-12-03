type Env = Readonly<Record<string, string | undefined>>;

export function isAppServiceEnvironment(env: Env = process.env): boolean {
  return Boolean(env.WEBSITE_INSTANCE_ID || env.WEBSITE_SITE_NAME);
}

export function isHostedEnvironment(env: Env = process.env): boolean {
  return (
    isAppServiceEnvironment(env) ||
    Boolean(env.RENDER) ||
    env.DEPLOY_ENV === "hosted"
  );
}
