const REQUIRED = ['DATABASE_URL', 'JWT_SECRET'];

export function assertRequiredEnv(env: NodeJS.ProcessEnv) {
  const missing = REQUIRED.filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`,
    );
  }
}
