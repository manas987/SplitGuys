import type { AddFriend } from "@repo/validator";
import { pool } from "../../db/client";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import * as svc from "./friendsService";

export const ADD_LIMIT = { name: "add-friend", limit: 60, windowMs: 3_600_000, per: "user" as const };

export const list = ({ user }: C) => svc.listFriends(pool(), user.id);

export const add = async ({ user, body }: C<typeof AddFriend>) =>
  json(await svc.addFriend(pool(), user.id, body), { status: 201 });

export const get = ({ user, params }: C) => svc.getFriend(pool(), user.id, params.userId!);

export const remove = ({ user, params }: C) => svc.removeFriend(pool(), user.id, params.userId!);
