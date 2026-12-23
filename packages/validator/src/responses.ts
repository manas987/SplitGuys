// Response shapes (plain TS). Every *Minor field is a decimal-integer string on the wire.
import type { SplitType } from "@repo/core";
import type { z } from "zod";
import type { Payer, Split } from "./expenses";
import type { GroupType } from "./groups";

export type UserStatus = "active" | "invited" | "deleted";
export type User = {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  defaultCurrency: string;
};
/** Someone else: never their email (only /me returns your own). */
export type PublicUser = {
  id: string;
  name: string;
  status: UserStatus;
};
export type AuthResponse = { user: User; token?: string }; // token only when client = 'mobile'

/** Signed: + = owed to me. */
export type Money = { currencyCode: string; amountMinor: string };
export type Debt = {
  fromUserId: string;
  toUserId: string;
  currencyCode: string;
  amountMinor: string;
};

export type Friend = { user: PublicUser; balances: Money[] };
export type FriendDetail = Friend & {
  /** False for someone I only share a group or expense with (or a deleted account): no friend actions. Old servers omit it. */
  isFriend?: boolean;
  groups: {
    groupId: string | null;
    groupName: string | null;
    balances: Money[];
  }[];
  /** As `GroupDetail.recordedPaymentIds`, for payments this friend and I are both in (any group or none). */
  recordedPaymentIds?: string[];
};

export type Group = {
  id: string;
  name: string;
  type: GroupType;
  simplifyDebts: boolean;
  defaultCurrency: string;
  members: PublicUser[];
  myBalances: Money[];
  deletedAt: string | null;
  /** Same-origin, auth-only image URL; `?v=` changes with every new photo. Null = no cover. */
  coverUrl: string | null;
};
/** Per currency: live expenses only (payments excluded); myShareMinor = what I owe of them. */
export type GroupTotal = { currencyCode: string; spentMinor: string; myShareMinor: string };
export type GroupDetail = Group & {
  memberBalances: { userId: string; balances: Money[] }[];
  originalDebts: Debt[];
  simplifiedDebts: Debt[];
  totals: GroupTotal[];
  /**
   * The newest 20 payments I recorded here (deleted ones too), read before the balances: each is already in them
   * (or deleted). Settle up doesn't take a queued payment with one of these ids off again (B-116). Old servers omit it.
   */
  recordedPaymentIds?: string[];
};

/** Stored exactly as submitted, i.e. the request (wire) form with money as strings. */
export type SplitInputJson = {
  payers: z.input<typeof Payer>[];
  split: z.input<typeof Split>;
};
export type Receipt = { id: string; url: string };
export type Expense = {
  id: string;
  groupId: string | null;
  description: string;
  details: string | null;
  category: string;
  amountMinor: string;
  currencyCode: string;
  date: string; // YYYY-MM-DD
  isPayment: boolean;
  splitType: SplitType | "payment";
  splitInput: SplitInputJson | null;
  shares: { userId: string; paidMinor: string; owedMinor: string }[];
  users: PublicUser[];
  receipt: Receipt | null;
  commentsCount: number;
  myNetMinor: string;
  createdBy: string;
  /** Who added it, even when not in the split ("Added by Someone", raw m-expense-detail). Optional: older servers omit it. */
  author?: PublicUser | null;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  deletedBy: string | null;
};

export type Comment = {
  id: string;
  expenseId: string;
  kind: "user" | "system";
  content: string;
  user: PublicUser | null;
  createdAt: string;
};

export type ActivityType =
  | "expense_created"
  | "expense_updated"
  | "expense_deleted"
  | "expense_restored"
  | "payment_created"
  | "comment_created"
  | "group_created"
  | "group_updated"
  | "group_deleted"
  | "group_restored"
  | "member_added"
  | "member_removed"
  | "friend_added"
  | "friend_removed";
export type Activity = {
  id: string;
  type: ActivityType;
  actor: PublicUser;
  groupId: string | null;
  expenseId: string | null;
  payload: Record<string, unknown>;
  myEffect: Money | null;
  createdAt: string;
};

export type Balances = {
  totals: {
    currencyCode: string;
    owedToMeMinor: string;
    iOweMinor: string;
    netMinor: string;
  }[];
  friends: Friend[];
  groups: { groupId: string; name: string; balances: Money[] }[];
};

export type Page<T> = { items: T[]; nextCursor: string | null };
export type Health = { ok: true };

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "INVALID_CODE"
  | "NAME_REQUIRED"
  | "CSRF_REJECTED"
  | "NOT_FOUND"
  | "BALANCE_NOT_ZERO"
  | "BALANCES_NOT_SETTLED"
  | "ALREADY_MEMBER"
  | "ALREADY_FRIENDS"
  | "ALREADY_IMPORTED"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "SPLIT_INVALID"
  | "NOT_PARTICIPANT_ELIGIBLE"
  | "RATE_LIMITED"
  | "ID_TAKEN"
  | "STALE_EDIT"
  | "GROUP_FULL"
  | "OVERPAYMENT"
  | "REALTIME_OFF"
  | "FX_UNAVAILABLE"
  | "INTERNAL";
export type ErrorBody = {
  error: { code: ErrorCode; message: string; details?: unknown };
};

export type ImportPersonSuggestion = { kind: "me" } | { kind: "user"; userId: string } | null;
export type ImportPreview = {
  people: { name: string; suggestion: ImportPersonSuggestion }[];
  expenses: number;
  payments: number;
  skipped: { line: number; reason: string }[];
  dates: { from: string; to: string } | null;
  /** Splitwise's own "Total balance" rows, amounts index-aligned with people (minor units). */
  totals: { currencyCode: string; amounts: string[] }[];
  /** The imported rows add up to Splitwise's totals. */
  totalsMatch: boolean;
  /** Group id if this exact file was already imported by me (and that group still exists). */
  alreadyImported: string | null;
};
export type ImportResult = { groupId: string; expenses: number; payments: number; skipped: number };

/** One expense, my share of it (GET /me/spending). Money is minor units as a string. */
export type SpendingRow = {
  id: string; date: string; description: string; category: string;
  groupId: string | null; groupName: string | null; currencyCode: string; minor: string;
};

/** A group's join link (POST /groups/:id/invite to get it, PATCH to reset it). */
export type GroupInvite = { code: string; url: string };
/** GET /invites/:code: what you'd be joining. */
export type InvitePreview = { groupId: string; name: string; memberCount: number; isMember: boolean };
