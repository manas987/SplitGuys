import * as friends from "@/server/features/Friends/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, friends.get);
export const DELETE = route({ auth: true }, friends.remove);
