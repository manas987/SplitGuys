import { Doto_900Black } from "@expo-google-fonts/doto/900Black";
import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { ApiProvider, onRestored, registerQueue, useLiveSync, useMe, watchConflicts } from "@repo/api-client/react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useFonts } from "expo-font";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import { makeApi } from "@/state/api";
import { AuthProvider, useAuth } from "@/state/AuthProvider";
import { takeJoin } from "@/state/pendingJoin";
import { persist, queryClient } from "@/state/queryClient";
import { loadScheme } from "@/state/theme";
import { toast, ToastHost } from "@/ui/Toast";
import { ActionSheetHost } from "@/ui/ActionSheet";
import { useColors } from "@/ui/theme";

SplashScreen.preventAutoHideAsync();
void loadScheme(); // the saved Light/Dark choice, applied while the splash is still up

const SIGNED_IN = [
  "(tabs)", "groups/new", "groups/[id]/index", "groups/[id]/settings", "friends/index", "friends/add",
  "friends/[id]", "expenses/index", "expenses/[id]/index", "expenses/[id]/edit", "account/delete", "import", "spending", "join/[code]",
];
const MODALS = ["expenses/new", "settle"];

function RootStack() {
  const { status } = useAuth();
  const c = useColors();
  const [fontsLoaded, fontError] = useFonts({ BricolageGrotesque_600SemiBold, Doto_900Black, Inter_400Regular, Inter_600SemiBold });
  const ready = status !== "loading" && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  // A join link opened while signed out: go there as soon as sign-in finishes.
  // Only after a real sign-in: on a signed-in cold start the router already opens the link itself (hunt #25).
  const was = useRef(status);
  useEffect(() => {
    // takeJoin empties the slot, so a re-run of this effect can't push the join screen twice.
    const code = status === "signedIn" && was.current === "signedOut" ? takeJoin() : null;
    was.current = status;
    if (code) router.push(`/join/${code}`);
  }, [status]);

  if (!ready) return null;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={status === "signedIn"}>
          {SIGNED_IN.map((name) => <Stack.Screen key={name} name={name} />)}
          {MODALS.map((name) => <Stack.Screen key={name} name={name} options={{ presentation: "modal" }} />)}
        </Stack.Protected>
        <Stack.Protected guard={status === "signedOut"}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
      {status === "signedIn" ? <LiveSync /> : null}
      <ToastHost />
      <ActionSheetHost />
    </>
  );
}

/** One live-sync socket while signed in: other people's changes show up without pulling to refresh. */
function LiveSync() {
  useLiveSync(useMe().data?.id);
  return null;
}

// An edit that lost to someone else's newer one is announced even after its screen closed.
watchConflicts(queryClient, (m) => toast(m));

// onUnauthorized (expired token) → signOut → Stack.Protected routes to (auth)/login.
function Api({ children }: { children: ReactNode }) {
  const { signOut } = useAuth();
  const api = useMemo(() => {
    const a = makeApi(() => void signOut(undefined, true));
    registerQueue(queryClient, a); // queued writes restored from storage run through this api
    return a;
  }, [signOut]);
  return <ApiProvider api={api}>{children}</ApiProvider>;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <PersistQueryClientProvider client={queryClient} persistOptions={persist} onSuccess={() => onRestored(queryClient)}>
      <AuthProvider>
        <Api>
          <RootStack />
        </Api>
      </AuthProvider>
    </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
