import { AddFriend } from "@repo/validator";
import * as friends from "@/server/features/Friends/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, friends.list);
export const POST = route({ auth: true, body: AddFriend, rateLimit: friends.ADD_LIMIT }, friends.add);
