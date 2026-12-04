import type { AddMember, CreateGroup, UpdateGroup } from "@repo/validator";
import { pool } from "../../db/client";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import * as svc from "./groupsService";

export const MEMBER_LIMIT = { name: "add-member", limit: 60, windowMs: 3_600_000, per: "user" as const };

export const list = ({ user }: C) => svc.listGroups(pool(), user.id);

export const create = async ({ user, body }: C<typeof CreateGroup>) =>
  json(await svc.createGroup(pool(), user.id, body), { status: 201 });

export const get = ({ user, params }: C) => svc.groupDetail(pool(), params.id!, user.id);

export const update = ({ user, params, body }: C<typeof UpdateGroup>) =>
  svc.updateGroup(pool(), user.id, params.id!, body);

export const remove = ({ user, params }: C) => svc.deleteGroup(pool(), user.id, params.id!);

export const restore = ({ user, params }: C) => svc.restoreGroup(pool(), user.id, params.id!);

export const addMember = async ({ user, params, body }: C<typeof AddMember>) =>
  json(await svc.addMember(pool(), user.id, params.id!, body), { status: 201 });

export const removeMember = ({ user, params }: C) =>
  svc.removeMember(pool(), user.id, params.id!, params.userId!);
