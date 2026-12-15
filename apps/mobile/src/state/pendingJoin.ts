// A join link that arrived while signed out: remembered here, opened right after sign-in (see app/_layout.tsx).
let code: string | null = null;
const UUID = /\/join\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

/** Remembers the code if `path` is a join link; returns it. */
export const rememberJoin = (path: string) => (code = UUID.exec(path)?.[1]?.toLowerCase() ?? code);
/** The remembered code, once. */
export const takeJoin = () => { const c = code; code = null; return c; };
