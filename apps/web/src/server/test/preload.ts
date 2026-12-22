// bun test preload (apps/web/bunfig.toml): never let tests touch the dev DB.
const url = process.env.TEST_DATABASE_URL;
if (!url)
  throw new Error(
    "TEST_DATABASE_URL is not set (copy apps/web/.env.example to apps/web/.env)",
  );
if (url === process.env.DATABASE_URL)
  throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL: tests TRUNCATE every table");
process.env.DATABASE_URL = url;
process.env.DATABASE_URL_UNPOOLED = "";
// Never reach real services from tests, even when apps/web/.env holds real keys.
for (const k of ["BLOB_READ_WRITE_TOKEN", "RESEND_API_KEY", "ABLY_API_KEY"]) delete process.env[k];

// next/server's after() throws outside a request. Tests that read mail stub bg.after themselves; the rest drop it.
const { bg } = await import("../mail/mail");
bg.after = () => {};
