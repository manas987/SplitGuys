import { CreateComment } from "@repo/validator";
import * as comments from "@/server/features/Comments/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, comments.list);
export const POST = route({ auth: true, body: CreateComment, rateLimit: comments.CREATE_LIMIT }, comments.create);
