import type { UpdateMe } from "@repo/validator";
import { pool } from "../../db/client";
import type { Ctx } from "../../http/route";
import { getMe, updateMe } from "./meService";

export const get = ({ user }: Ctx<true, undefined, undefined>) => getMe(pool(), user.id);

export const update = ({ user, body }: Ctx<true, typeof UpdateMe, undefined>) =>
  updateMe(pool(), user.id, body);
