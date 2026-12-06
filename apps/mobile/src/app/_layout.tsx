import { InstrumentSerif_400Regular } from "@expo-google-fonts/instrument-serif/400Regular";
import { InstrumentSerif_400Regular_Italic } from "@expo-google-fonts/instrument-serif/400Regular_Italic";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { ApiProvider } from "@repo/api-client/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect, useMemo } from "react";
import { makeApi } from "@/state/api";
import { AuthProvider, useAuth } from "@/state/AuthProvider";
import { queryClient } from "@/state/queryClient";
import { ToastHost } from "@/ui/Toast";
import { useColors } from "@/ui/theme";

SplashScreen.preventAutoHideAsync();

const SIGNED_IN = [
  "(tabs)", "groups/new", "groups/[id]/index", "groups/[id]/settings", "friends/index", "friends/add",
  "friends/[id]", "expenses/[id]/index", "expenses/[id]/edit", "account/delete",
];
const MODALS = ["expenses/new", "settle"];

function RootStack() {
  const { status } = useAuth();
  const c = useColors();
  const [fontsLoaded, fontError] = useFonts({ InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic, Inter_400Regular, Inter_600SemiBold });
  const ready = status !== "loading" && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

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
      <ToastHost />
    </>
  );
}

// onUnauthorized (expired token) → signOut → Stack.Protected routes to (auth)/login.
function Api({ children }: { children: ReactNode }) {
  const { signOut } = useAuth();
  const api = useMemo(() => makeApi(() => void signOut()), [signOut]);
  return <ApiProvider api={api}>{children}</ApiProvider>;
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Api>
          <RootStack />
        </Api>
      </AuthProvider>
    </QueryClientProvider>
  );
}
