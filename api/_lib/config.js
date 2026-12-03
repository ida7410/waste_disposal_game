// Server settings from environment variables (SPEC.md 14.2). Never logged.
// MONGODB_URI   connection string (secret; only in the API host's settings)
// DB_NAME       database name, default "sortright"
// ALLOWED_ORIGINS  comma-separated origins allowed by CORS

export function readConfig(env = process.env) {
  return {
    mongoUri: env.MONGODB_URI ?? '',
    dbName: env.DB_NAME || 'sortright',
    allowedOrigins: (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  };
}
