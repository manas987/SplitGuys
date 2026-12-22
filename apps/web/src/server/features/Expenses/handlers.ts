import type { ExpenseInput, ExpenseListQuery, ExpenseUpdate } from "@repo/validator";
import { pool } from "../../db/client";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import * as svc from "./expensesService";

// Generous per-user caps (T-08): an offline phone syncing a backlog must never hit them.
/** New expenses and payments share one bucket. */
export const MONEY_WRITE_LIMIT = { name: "money-write", limit: 600, windowMs: 3_600_000, per: "user" as const };
export const EDIT_LIMIT = { name: "expense-edit", limit: 600, windowMs: 3_600_000, per: "user" as const };

export const list = ({ user, query }: C<undefined, typeof ExpenseListQuery>) =>
  svc.listExpenses(pool(), user.id, query);

export const create = async ({ user, body }: C<typeof ExpenseInput>) =>
  json(await svc.createExpense(pool(), user.id, body), { status: 201 });

export const get = ({ user, params }: C) => svc.getExpense(pool(), user.id, params.id!);

export const update = ({ user, params, body }: C<typeof ExpenseUpdate>) =>
  svc.updateExpense(pool(), user.id, params.id!, body);

export const remove = ({ user, params }: C) => svc.deleteExpense(pool(), user.id, params.id!);

export const restore = ({ user, params }: C) => svc.restoreExpense(pool(), user.id, params.id!);
