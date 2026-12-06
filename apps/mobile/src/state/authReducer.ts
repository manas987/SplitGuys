export type AuthState =
  | { status: "loading"; token: null }
  | { status: "signedOut"; token: null; notice?: string }
  | { status: "signedIn"; token: string };

export type AuthAction =
  | { type: "loaded"; token: string | null }
  | { type: "signIn"; token: string }
  | { type: "signOut"; notice?: string };

export const initialAuth: AuthState = { status: "loading", token: null };

export function authReducer(_state: AuthState, action: AuthAction): AuthState {
  if (action.type === "signOut") return action.notice ? { status: "signedOut", token: null, notice: action.notice } : { status: "signedOut", token: null };
  if (!action.token) return { status: "signedOut", token: null };
  return { status: "signedIn", token: action.token };
}
