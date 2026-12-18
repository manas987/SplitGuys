// The Appearance choice (System / Light / Dark), kept on the device and applied at startup.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";

export type Scheme = "system" | "light" | "dark";
const KEY = "splitguys-theme";
let current: Scheme = "system";

const apply = (s: Scheme) => {
  current = s;
  Appearance.setColorScheme(s === "system" ? "unspecified" : s);
};

export const getScheme = () => current;

export function setScheme(s: Scheme) {
  apply(s);
  void AsyncStorage.setItem(KEY, s).catch(() => {}); // best effort: worst case it resets to System next launch
}

/** Called once at startup, before the first screen paints. */
export async function loadScheme() {
  const s = await AsyncStorage.getItem(KEY).catch(() => null);
  if (s === "light" || s === "dark") apply(s);
}
