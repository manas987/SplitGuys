// bun test preload (apps/web/bunfig.toml): never let tests touch the dev DB.
const url = process.env.TEST_DATABASE_URL;
if (!url)
  throw new Error(
    "TEST_DATABASE_URL is not set (copy apps/web/.env.example to apps/web/.env)",
  );
process.env.DATABASE_URL = url;
