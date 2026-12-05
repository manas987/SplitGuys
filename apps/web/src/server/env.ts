import { z } from "zod";

// Every key here must also be in apps/web/.env.example (envDrift.test.ts).
export const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_ORIGIN: z.url().default("http://localhost:3000"),
  RECEIPTS_DIR: z.string().min(1).default("./.data/receipts"),
  MOBILE_RELEASES_DIR: z.string().min(1).default("../mobile/dist"),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});
export type Env = z.output<typeof EnvSchema>;

/** Parsed on every call (cheap) so tests can change process.env between cases. */
export const env = (): Env => EnvSchema.parse(process.env);
