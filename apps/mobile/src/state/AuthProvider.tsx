import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useReducer } from "react";
import { authReducer, type AuthState, initialAuth } from "./authReducer";
import { Image } from "expo-image";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CACHE_KEY } from "@repo/api-client/react";
import { queryClient } from "./queryClient";
import { tokenStore } from "./tokenStore";

type Auth = AuthState & { signIn: (token: string) => Promise<void>; signOut: (notice?: string, expired?: boolean) => Promise<void> };

const AuthContext = createContext<Auth | null>(null);

// Routing follows `status` via Stack.Protected in app/_layout.tsx, so signOut (also the api
// client's onUnauthorized) lands on (auth)/login without an explicit router call.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialAuth);

  useEffect(() => {
    tokenStore.get().then(
      (token) => dispatch({ type: "loaded", token }),
      () => dispatch({ type: "loaded", token: null }),
    );
  }, []);

  const signIn = useCallback(async (token: string) => {
    await tokenStore.set(token);
    dispatch({ type: "signIn", token });
  }, []);

  // notice: shown once on the login screen (e.g. after account deletion).
  // expired (a 401): keep the cache, so writes queued offline still sync once the same person signs back in.
  const signOut = useCallback(async (notice?: string, expired = false) => {
    await tokenStore.clear();
    // Delete the stored copy too: an app kill in the next second would otherwise restore the old account's data.
    if (!expired) { queryClient.clear(); Image.clearMemoryCache().catch(() => {}); await AsyncStorage.removeItem(CACHE_KEY).catch(() => {}); }
    dispatch({ type: "signOut", notice });
  }, []);

  const value = useMemo(() => ({ ...state, signIn, signOut }), [state, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
