import { InstrumentSerif_400Regular } from "@expo-google-fonts/instrument-serif/400Regular";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AuthProvider, useAuth } from "@/state/AuthProvider";
import { queryClient } from "@/state/queryClient";
import { useColors } from "@/ui/theme";

SplashScreen.preventAutoHideAsync();

function RootStack() {
  const { status } = useAuth();
  const c = useColors();
  const [fontsLoaded, fontError] = useFonts({ InstrumentSerif_400Regular, Inter_400Regular, Inter_600SemiBold });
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
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={status === "signedOut"}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

// ponytail: ApiProvider from @repo/api-client wraps here once WEB lands it (phase 2).
export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </QueryClientProvider>
  );
}
