import * as friends from "@/server/features/Friends/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const GET = route({ auth: true }, friends.get);
export const DELETE = route({ auth: true, rateLimit: WRITE_LIMIT }, friends.remove);
