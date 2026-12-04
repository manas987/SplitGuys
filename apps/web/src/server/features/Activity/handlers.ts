import type { PageQuery } from "@repo/validator";
import { pool } from "../../db/client";
import type { AuthCtx as C } from "../../http/route";
import { listActivity } from "./activityService";

export const list = ({ user, query }: C<undefined, typeof PageQuery>) => listActivity(pool(), user.id, query);
