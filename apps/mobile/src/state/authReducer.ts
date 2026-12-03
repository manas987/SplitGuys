export type AuthState =
  | { status: "loading"; token: null }
  | { status: "signedOut"; token: null }
  | { status: "signedIn"; token: string };

export type AuthAction =
  | { type: "loaded"; token: string | null }
  | { type: "signIn"; token: string }
  | { type: "signOut" };

export const initialAuth: AuthState = { status: "loading", token: null };

export function authReducer(_state: AuthState, action: AuthAction): AuthState {
  if (action.type === "signOut" || !action.token) return { status: "signedOut", token: null };
  return { status: "signedIn", token: action.token };
}
