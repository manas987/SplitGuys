// Mutation definitions (request + cache effect) and the hooks the apps use.
// Per-call callbacks (navigate, toast) go in `mutate(vars, { onSuccess })`.
import { MutationObserver, useMutation, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import type {
  AddMemberInput, AddFriendInput, Api, CreateCommentInput, CreateGroupInput, ExpenseInputBody, ExpenseUpdateBody,
  DeleteAccountInput, ImportSplitwiseBody, PaymentInputBody, ReceiptFile, UpdateGroupInput, AuthStartInput, VerifyCodeInput, UpdateMeInput,
} from "../endpoints.ts";
import { keys } from "../keys.ts";
import type { AuthResponse } from "@repo/validator";
import { useApi } from "./ApiProvider.tsx";

type Def<V, R> = { fn: (api: Api, vars: V) => Promise<R>; after: (qc: QueryClient, data: R) => unknown };

const def = <V, R>(fn: Def<V, R>["fn"], after: Def<V, R>["after"]): Def<V, R> => ({ fn, after });
const invalidate =
  (...ks: QueryKey[]) =>
  (qc: QueryClient) =>
    Promise.all(ks.map((queryKey) => qc.invalidateQueries({ queryKey })));
/** Who queued the writes in the cache (stored on each, see offline.ts ownerMeta). */
const queueOwner = (qc: QueryClient): string | undefined =>
  qc.getMutationCache().getAll().map((m) => m.meta?.owner as string | undefined).find(Boolean);

const signedIn = (qc: QueryClient, r: AuthResponse) => {
  // Never show the previous user's cached data. Writes queued offline survive signing back in as the
  // same person (e.g. after a 401), but are never sent as someone else.
  // `me` can be gone (a failed refetch, a restart after the 401): the queued writes record who made them.
  const prev = qc.getQueryData<AuthResponse["user"]>(keys.me())?.id ?? queueOwner(qc);
  if (prev === r.user.id) qc.getQueryCache().clear();
  else qc.clear();
  qc.setQueryData(keys.me(), r.user);
  if (prev === r.user.id) resendUnauthorized(qc);
};

/** Writes replayed while the session had expired all failed with 401: send them again (same ids, no duplicates). */
function resendUnauthorized(qc: QueryClient) {
  for (const m of qc.getMutationCache().getAll()) {
    if (m.state.status !== "error" || (m.state.error as { code?: string } | null)?.code !== "UNAUTHENTICATED") continue;
    qc.getMutationCache().remove(m);
    new MutationObserver<unknown, Error, unknown>(qc, { mutationKey: m.options.mutationKey }).mutate(m.state.variables).catch(() => {});
  }
}

// Anything that can move money or membership refreshes every balance-bearing view.
const money = invalidate(keys.expenses(), keys.balances(), keys.groups(), keys.friends(), keys.activity());
const friendsChanged = invalidate(keys.friends(), keys.balances(), keys.activity());

export const mutations = {
  authStart: def((api, v: AuthStartInput) => api.auth.start(v), () => {}),
  verifyCode: def((api, v: VerifyCodeInput) => api.auth.verify(v), signedIn),
  logout: def((api, _: void) => api.auth.logout(), (qc) => qc.clear()),
  updateMe: def((api, v: UpdateMeInput) => api.me.update(v), invalidate(keys.me(), keys.expenses(), keys.balances(), keys.groups(), keys.friends(), keys.activity())),
  deleteAccount: def((api, v: DeleteAccountInput) => api.me.delete(v), (qc) => qc.clear()),

  addFriend: def((api, v: AddFriendInput) => api.friends.add(v), friendsChanged),
  removeFriend: def((api, userId: string) => api.friends.remove(userId), friendsChanged),

  createGroup: def(
    (api, v: CreateGroupInput) => api.groups.create(v),
    invalidate(keys.groups(), keys.balances(), keys.activity()),
  ),
  updateGroup: def(
    (api, v: { groupId: string; input: UpdateGroupInput }) => api.groups.update(v.groupId, v.input),
    money, // simplifyDebts changes debts shown on friend/group views
  ),
  uploadGroupCover: def(
    (api, v: { groupId: string; file: ReceiptFile }) => api.groups.uploadCover(v.groupId, v.file),
    invalidate(keys.groups(), keys.activity()),
  ),
  removeGroupCover: def((api, groupId: string) => api.groups.removeCover(groupId), invalidate(keys.groups(), keys.activity())),
  deleteGroup: def((api, groupId: string) => api.groups.remove(groupId), money),
  restoreGroup: def((api, groupId: string) => api.groups.restore(groupId), money),
  addMember: def(
    (api, v: { groupId: string; input: AddMemberInput }) => api.groups.addMember(v.groupId, v.input),
    money, // email path also creates a friendship
  ),
  groupInvite: def((api, v: { groupId: string; reset?: boolean }) => api.groups.invite(v.groupId, v.reset), () => {}),
  joinGroup: def((api, code: string) => api.invites.join(code), invalidate(keys.groups(), keys.balances(), keys.friends(), keys.activity(), ["invites"])),
  removeMember: def(
    (api, v: { groupId: string; userId: string }) => api.groups.removeMember(v.groupId, v.userId),
    money,
  ),

  createExpense: def((api, v: ExpenseInputBody) => api.expenses.create(v), money),
  updateExpense: def(
    (api, v: { expenseId: string; input: ExpenseUpdateBody }) => api.expenses.update(v.expenseId, v.input),
    money,
  ),
  deleteExpense: def((api, expenseId: string) => api.expenses.remove(expenseId), money),
  restoreExpense: def((api, expenseId: string) => api.expenses.restore(expenseId), money),
  createPayment: def((api, v: PaymentInputBody) => api.payments.create(v), money),
  previewSplitwise: def((api, csv: string) => api.imports.previewSplitwise(csv), () => {}),
  importSplitwise: def((api, v: ImportSplitwiseBody) => api.imports.splitwise(v), money),

  createComment: def(
    (api, v: { expenseId: string; input: CreateCommentInput }) => api.comments.create(v.expenseId, v.input),
    invalidate(keys.expenses(), keys.activity()), // comments list + commentsCount
  ),
  deleteComment: def((api, commentId: string) => api.comments.remove(commentId), invalidate(keys.expenses())),
  uploadReceipt: def(
    (api, v: { expenseId: string; file: ReceiptFile }) => api.receipts.upload(v.expenseId, v.file),
    invalidate(keys.expenses()),
  ),
  deleteReceipt: def((api, expenseId: string) => api.receipts.remove(expenseId), invalidate(keys.expenses())),
};

export type Mutations = typeof mutations;
type Vars<N extends keyof Mutations> = Mutations[N] extends Def<infer V, any> ? V : never;
type Data<N extends keyof Mutations> = Mutations[N] extends Def<any, infer R> ? R : never;

export function mutationOptions<N extends keyof Mutations>(name: N, api: Api, qc: QueryClient) {
  const d = mutations[name] as unknown as Def<Vars<N>, Data<N>>;
  return {
    mutationFn: (vars: Vars<N>) => d.fn(api, vars),
    onSuccess: async (data: Data<N>) => {
      await d.after(qc, data);
    },
  };
}

/**
 * Not queueable: sent now or failing now. Offline it fails at once with a NetworkError (the screen says so)
 * instead of pausing silently and running later by surprise, e.g. a delete-account after the user gave up (hunt #33).
 */
function useNamed<N extends keyof Mutations>(name: N) {
  return useMutation({ ...mutationOptions(name, useApi(), useQueryClient()), networkMode: "always" });
}

// The money writes (useCreateExpense, …) are queueable offline: see offline.ts.
export const useAuthStart = () => useNamed("authStart");
export const useVerifyCode = () => useNamed("verifyCode");
export const useLogout = () => useNamed("logout");
export const useUpdateMe = () => useNamed("updateMe");
export const useDeleteAccount = () => useNamed("deleteAccount");
export const useAddFriend = () => useNamed("addFriend");
export const useRemoveFriend = () => useNamed("removeFriend");
export const useCreateGroup = () => useNamed("createGroup");
export const useUpdateGroup = () => useNamed("updateGroup");
export const useUploadGroupCover = () => useNamed("uploadGroupCover");
export const useRemoveGroupCover = () => useNamed("removeGroupCover");
export const useDeleteGroup = () => useNamed("deleteGroup");
export const useRestoreGroup = () => useNamed("restoreGroup");
export const useAddMember = () => useNamed("addMember");
export const useRemoveMember = () => useNamed("removeMember");
export const useGroupInvite = () => useNamed("groupInvite");
export const useJoinGroup = () => useNamed("joinGroup");
export const useRestoreExpense = () => useNamed("restoreExpense");
export const usePreviewSplitwise = () => useNamed("previewSplitwise");
export const useImportSplitwise = () => useNamed("importSplitwise");
export const useDeleteComment = () => useNamed("deleteComment");
export const useUploadReceipt = () => useNamed("uploadReceipt");
export const useDeleteReceipt = () => useNamed("deleteReceipt");
