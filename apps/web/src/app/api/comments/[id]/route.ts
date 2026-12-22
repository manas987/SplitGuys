import * as comments from "@/server/features/Comments/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const DELETE = route({ auth: true, rateLimit: WRITE_LIMIT }, comments.remove);
