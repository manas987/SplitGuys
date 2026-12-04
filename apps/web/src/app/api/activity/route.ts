import { PageQuery } from "@repo/validator";
import * as activity from "@/server/features/Activity/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true, query: PageQuery }, activity.list);
