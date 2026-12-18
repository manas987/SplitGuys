// A join link that arrived while signed out: remembered here, opened right after sign-in (see app/_layout.tsx).
import { UUID_RE } from "@repo/validator";

let code: string | null = null;
const UUID = new RegExp(`/join/(${UUID_RE.source.slice(1, -1)})`, "i");

/** Remembers the code if `path` is a join link; returns it. */
export const rememberJoin = (path: string) => (code = UUID.exec(path)?.[1]?.toLowerCase() ?? code);
/** The remembered code, once. */
export const takeJoin = () => { const c = code; code = null; return c; };
