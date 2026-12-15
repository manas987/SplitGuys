import { rememberJoin } from "@/state/pendingJoin";

// Every link that opens the app passes through here. Join links are remembered so a signed-out user
// still lands on the join screen after signing in; the path itself is left unchanged.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  rememberJoin(path);
  return path;
}
