import * as download from "@/server/features/Download/handlers";
import { route } from "@/server/http/route";

export const GET = route(
  { auth: false, rateLimit: { name: "download-android", limit: 20, windowMs: 10 * 60_000, onlyBehindProxy: true } },
  download.android,
);
