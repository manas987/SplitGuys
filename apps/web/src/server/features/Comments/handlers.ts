import type { CreateComment } from "@repo/validator";
import { pool } from "../../db/client";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import * as svc from "./commentsService";

export const list = ({ user, params }: C) => svc.listComments(pool(), user.id, params.id!);

export const create = async ({ user, params, body }: C<typeof CreateComment>) =>
  json(await svc.createComment(pool(), user.id, params.id!, body.content, body.id), { status: 201 });

export const remove = ({ user, params }: C) => svc.deleteComment(pool(), user.id, params.id!);
