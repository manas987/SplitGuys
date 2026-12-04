import { pool } from "../../db/client";
import type { AuthCtx as C } from "../../http/route";
import { getBalances } from "./balancesService";

export const get = ({ user }: C) => getBalances(pool(), user.id);
