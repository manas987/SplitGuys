// Offline-first (see api-client offline.ts): the cache and queued writes persist in AsyncStorage.
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { persistOptions, queryDefaults } from "@repo/api-client/react";
import { focusManager, onlineManager, QueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";
import { randomUUID } from "expo-crypto";

// Hermes has no crypto.randomUUID; queued creates need it for their client-chosen ids.
const g = globalThis as { crypto?: { randomUUID?: () => string } };
g.crypto ??= {};
g.crypto.randomUUID ??= randomUUID;

// React Native has no online/offline events: NetInfo drives React Query's pause/resume.
onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false)));

// …nor window focus: coming back to the app refetches (safety net for a missed live-sync ping).
focusManager.setEventListener((setFocused) => {
  const sub = AppState.addEventListener("change", (s) => setFocused(s === "active"));
  return () => sub.remove();
});

export const queryClient = new QueryClient({ defaultOptions: queryDefaults });
export const persist = persistOptions(AsyncStorage);
