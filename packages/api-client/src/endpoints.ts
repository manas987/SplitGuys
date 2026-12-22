// Typed wrappers for every endpoint in spec §5. Request types are the zod *input* (wire) shapes,
// so money is a decimal string; responses come back untouched (money stays a string).
import type {
  Activity, AddFriend, AddMember, AuthResponse, Balances, Comment, CreateComment, CreateGroup, Expense,
  ExpenseInput, ExpenseUpdate, ExpenseListQuery, Friend, FriendDetail, Group, GroupDetail, Health, Page, PageQuery,
  AuthStart, DeleteAccount, PaymentInput, Receipt, UpdateGroup, VerifyCode, UpdateMe, User,
  ImportPreview, ImportResult, ImportSplitwiseInput, SpendingRow, GroupInvite, InvitePreview,
} from "@repo/validator";
import { createClient, type ClientOptions } from "./client.ts";

// Same as z.input<T>, without importing zod (not an api-client dependency).
type In<T extends { _zod: { input: unknown } }> = T["_zod"]["input"];
export type AuthStartInput = In<typeof AuthStart>;
export type VerifyCodeInput = In<typeof VerifyCode>;
export type UpdateMeInput = In<typeof UpdateMe>;
export type DeleteAccountInput = In<typeof DeleteAccount>;
export type AddFriendInput = In<typeof AddFriend>;
export type CreateGroupInput = In<typeof CreateGroup>;
export type UpdateGroupInput = In<typeof UpdateGroup>;
export type AddMemberInput = In<typeof AddMember>;
export type ExpenseInputBody = In<typeof ExpenseInput>;
export type ExpenseUpdateBody = In<typeof ExpenseUpdate>;
// z.coerce.number()'s input is `unknown`; clients always send a number.
type NumericLimit<T> = Omit<T, "limit"> & { limit?: number };
export type ExpenseListParams = NumericLimit<Partial<In<typeof ExpenseListQuery>>>;
export type PageParams = NumericLimit<Partial<In<typeof PageQuery>>>;
export type PaymentInputBody = In<typeof PaymentInput>;
export type CreateCommentInput = In<typeof CreateComment>;
export type ImportSplitwiseBody = In<typeof ImportSplitwiseInput>;
/** Browser File/Blob, or React Native's `{uri, name, type}` descriptor. */
export type ReceiptFile = Blob | { uri: string; name: string; type: string };

export type Api = ReturnType<typeof createApi>;

export function createApi(opts: ClientOptions) {
  const client = createClient(opts);
  const { request: r } = client;
  const id = encodeURIComponent;
  type Q = Record<string, string | number | undefined>;

  return {
    client,
    auth: {
      /** Mails a 6-digit code (10 min, 5 guesses). `newUser`: no account yet, so verify needs a name. 429. */
      start: (body: AuthStartInput) => r<{ newUser: boolean }>("POST", "/auth/start", { body }),
      /** Code → session (creates/claims the account). 400 INVALID_CODE, NAME_REQUIRED; 429. */
      verify: async (body: VerifyCodeInput) => {
        const res = await r<AuthResponse>("POST", "/auth/verify", { body });
        if (res.token) await opts.onToken?.(res.token);
        return res;
      },
      logout: () => r<void>("POST", "/auth/logout"),
    },
    me: {
      get: (signal?: AbortSignal) => r<User>("GET", "/me", { signal }),
      /** One page (oldest first) of my share of every live non-payment expense; see queries.spending for all of them. */
      spending: (cursor?: string, signal?: AbortSignal) =>
        r<{ rows: SpendingRow[]; nextCursor: string | null }>("GET", "/me/spending", { query: cursor ? { cursor } : undefined, signal }),
      update: (body: UpdateMeInput) => r<User>("PATCH", "/me", { body }),
      /** Code from auth.start(own email). 204 + every session revoked. 400 INVALID_CODE, 409 BALANCES_NOT_SETTLED, 429. */
      delete: (body: DeleteAccountInput) => r<void>("DELETE", "/me", { body }),
    },
    friends: {
      list: (signal?: AbortSignal) => r<Friend[]>("GET", "/friends", { signal }),
      add: (body: AddFriendInput) => r<Friend>("POST", "/friends", { body }),
      get: (userId: string, signal?: AbortSignal) => r<FriendDetail>("GET", `/friends/${id(userId)}`, { signal }),
      remove: (userId: string) => r<void>("DELETE", `/friends/${id(userId)}`),
    },
    groups: {
      list: (signal?: AbortSignal) => r<Group[]>("GET", "/groups", { signal }),
      create: (body: CreateGroupInput) => r<GroupDetail>("POST", "/groups", { body }),
      get: (groupId: string, signal?: AbortSignal) => r<GroupDetail>("GET", `/groups/${id(groupId)}`, { signal }),
      update: (groupId: string, body: UpdateGroupInput) =>
        r<GroupDetail>("PATCH", `/groups/${id(groupId)}`, { body }),
      remove: (groupId: string) => r<void>("DELETE", `/groups/${id(groupId)}`),
      restore: (groupId: string) => r<GroupDetail>("POST", `/groups/${id(groupId)}/restore`),
      addMember: (groupId: string, body: AddMemberInput) =>
        r<GroupDetail>("POST", `/groups/${id(groupId)}/members`, { body }),
      removeMember: (groupId: string, userId: string) =>
        r<void>("DELETE", `/groups/${id(groupId)}/members/${id(userId)}`),
      /** Group cover photo (any member). Same file shapes as receipts. */
      uploadCover: (groupId: string, file: ReceiptFile) => {
        const body = new FormData();
        body.append("file", file as Blob); // RN: {uri,name,type} descriptor
        return r<GroupDetail>("POST", `/groups/${id(groupId)}/cover`, { body });
      },
      removeCover: (groupId: string) => r<void>("DELETE", `/groups/${id(groupId)}/cover`),
      /** The group's join link, made on first ask. `reset` replaces it so old links stop working. */
      invite: (groupId: string, reset = false) => r<GroupInvite>(reset ? "PATCH" : "POST", `/groups/${id(groupId)}/invite`),
    },
    invites: {
      preview: (code: string, signal?: AbortSignal) => r<InvitePreview>("GET", `/invites/${id(code)}`, { signal }),
      join: (code: string) => r<{ groupId: string }>("POST", `/invites/${id(code)}`),
    },
    expenses: {
      list: (query: ExpenseListParams = {}, signal?: AbortSignal) =>
        r<Page<Expense>>("GET", "/expenses", { query: query as Q, signal }),
      create: (body: ExpenseInputBody) => r<Expense>("POST", "/expenses", { body }),
      get: (expenseId: string, signal?: AbortSignal) => r<Expense>("GET", `/expenses/${id(expenseId)}`, { signal }),
      update: (expenseId: string, body: ExpenseUpdateBody) =>
        r<Expense>("PATCH", `/expenses/${id(expenseId)}`, { body }),
      remove: (expenseId: string) => r<void>("DELETE", `/expenses/${id(expenseId)}`),
      restore: (expenseId: string) => r<Expense>("POST", `/expenses/${id(expenseId)}/restore`),
    },
    payments: {
      create: (body: PaymentInputBody) => r<Expense>("POST", "/payments", { body }),
    },
    imports: {
      previewSplitwise: (csv: string) => r<ImportPreview>("POST", "/import/splitwise/preview", { body: { csv } }),
      // The server may take up to 60 s (maxDuration): wait longer, or a successful import looks failed.
      splitwise: (body: ImportSplitwiseBody) => r<ImportResult>("POST", "/import/splitwise", { body, timeoutMs: 75_000 }),
    },
    comments: {
      list: (expenseId: string, signal?: AbortSignal) =>
        r<Comment[]>("GET", `/expenses/${id(expenseId)}/comments`, { signal }),
      create: (expenseId: string, body: CreateCommentInput) =>
        r<Comment>("POST", `/expenses/${id(expenseId)}/comments`, { body }),
      remove: (commentId: string) => r<void>("DELETE", `/comments/${id(commentId)}`),
    },
    receipts: {
      upload: (expenseId: string, file: ReceiptFile) => {
        const body = new FormData();
        // RN's FormData accepts the {uri,name,type} descriptor; its TS type only knows Blob.
        body.append("file", file as Blob);
        return r<Receipt>("POST", `/expenses/${id(expenseId)}/receipt`, { body });
      },
      remove: (expenseId: string) => r<void>("DELETE", `/expenses/${id(expenseId)}/receipt`),
      /** Absolute URL for a `Receipt.url` (needed on mobile; send the Bearer header with it). */
      url: (receiptUrl: string) => client.url(receiptUrl),
    },
    balances: {
      get: (signal?: AbortSignal) => r<Balances>("GET", "/balances", { signal }),
    },
    activity: {
      list: (query: PageParams = {}, signal?: AbortSignal) =>
        r<Page<Activity>>("GET", "/activity", { query: query as Q, signal }),
    },
    realtime: {
      /** Ably JWT for my own channel. 503 REALTIME_OFF when the server has no Ably key. */
      token: () => r<{ token: string }>("GET", "/realtime/token"),
    },
    /** USD-based exchange rates for display-only conversion (≈ totals). 503 FX_UNAVAILABLE if the provider is down. */
    fx: (signal?: AbortSignal) => r<{ base: string; rates: Record<string, number>; updatedAt: string }>("GET", "/fx", { signal }),
    health: () => r<Health>("GET", "/health"),
  };
}
