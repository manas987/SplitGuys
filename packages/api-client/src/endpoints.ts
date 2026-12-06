// Typed wrappers for every endpoint in spec §5. Request types are the zod *input* (wire) shapes,
// so money is a decimal string; responses come back untouched (money stays a string).
import type {
  Activity, AddFriend, AddMember, AuthResponse, Balances, Comment, CreateComment, CreateGroup, Expense,
  ExpenseInput, ExpenseListQuery, ForgotPassword, Friend, FriendDetail, Group, GroupDetail, Health, Login, Page, PageQuery,
  DeleteAccount, PaymentInput, Receipt, ResetPassword, Signup, UpdateGroup, UpdateMe, User,
} from "@repo/validator";
import { createClient, type ClientOptions } from "./client.ts";

// Same as z.input<T>, without importing zod (not an api-client dependency).
type In<T extends { _zod: { input: unknown } }> = T["_zod"]["input"];
export type SignupInput = In<typeof Signup>;
export type LoginInput = In<typeof Login>;
export type ForgotPasswordInput = In<typeof ForgotPassword>;
export type ResetPasswordInput = In<typeof ResetPassword>;
export type UpdateMeInput = In<typeof UpdateMe>;
export type DeleteAccountInput = In<typeof DeleteAccount>;
export type AddFriendInput = In<typeof AddFriend>;
export type CreateGroupInput = In<typeof CreateGroup>;
export type UpdateGroupInput = In<typeof UpdateGroup>;
export type AddMemberInput = In<typeof AddMember>;
export type ExpenseInputBody = In<typeof ExpenseInput>;
// z.coerce.number()'s input is `unknown`; clients always send a number.
type NumericLimit<T> = Omit<T, "limit"> & { limit?: number };
export type ExpenseListParams = NumericLimit<Partial<In<typeof ExpenseListQuery>>>;
export type PageParams = NumericLimit<Partial<In<typeof PageQuery>>>;
export type PaymentInputBody = In<typeof PaymentInput>;
export type CreateCommentInput = In<typeof CreateComment>;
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
      signup: (body: SignupInput) => r<AuthResponse>("POST", "/auth/signup", { body }),
      login: (body: LoginInput) => r<AuthResponse>("POST", "/auth/login", { body }),
      logout: () => r<void>("POST", "/auth/logout"),
      /** Always 204 (even for unknown emails). 429 RATE_LIMITED. */
      forgotPassword: (body: ForgotPasswordInput) => r<void>("POST", "/auth/forgot-password", { body }),
      /** 204; then log in. 400 INVALID_RESET_TOKEN (bad/used/expired) or VALIDATION_ERROR. 429. */
      resetPassword: (body: ResetPasswordInput) => r<void>("POST", "/auth/reset-password", { body }),
    },
    me: {
      get: (signal?: AbortSignal) => r<User>("GET", "/me", { signal }),
      update: (body: UpdateMeInput) => r<User>("PATCH", "/me", { body }),
      /** 204 + every session revoked. 401 INVALID_CREDENTIALS (wrong password), 409 BALANCES_NOT_SETTLED, 429. */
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
    },
    expenses: {
      list: (query: ExpenseListParams = {}, signal?: AbortSignal) =>
        r<Page<Expense>>("GET", "/expenses", { query: query as Q, signal }),
      create: (body: ExpenseInputBody) => r<Expense>("POST", "/expenses", { body }),
      get: (expenseId: string, signal?: AbortSignal) => r<Expense>("GET", `/expenses/${id(expenseId)}`, { signal }),
      update: (expenseId: string, body: ExpenseInputBody) =>
        r<Expense>("PATCH", `/expenses/${id(expenseId)}`, { body }),
      remove: (expenseId: string) => r<void>("DELETE", `/expenses/${id(expenseId)}`),
      restore: (expenseId: string) => r<Expense>("POST", `/expenses/${id(expenseId)}/restore`),
    },
    payments: {
      create: (body: PaymentInputBody) => r<Expense>("POST", "/payments", { body }),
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
    health: () => r<Health>("GET", "/health"),
  };
}
