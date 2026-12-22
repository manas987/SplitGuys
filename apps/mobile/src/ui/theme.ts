import { useColorScheme } from "react-native";

// From docs/product/design-system.md §2 (mobile light canvas is pure white; web still uses the paper tones). ponytail: two copies of ~30 values (web globals.css); extract a package if they drift.
const light = {
  bg: "#FFFFFF", bgSubtle: "#F4F4F5", surface: "#FFFFFF", surfaceRaised: "#FFFFFF",
  border: "#E6E6E8", borderStrong: "#D1D1D6",
  text: "#141413", textMuted: "#6B675F", textFaint: "#767167",
  ink: "#141413", onInk: "#FFFFFF",
  owed: "#17784D", owedBg: "#E3F3EA", owe: "#BA3E0B", oweBg: "#FCEAE1", settled: "#6B675F",
  accent: "#2F5BEA", danger: "#C8322B", warningBg: "#FFF4D6",
};
export type Colors = typeof light;
const dark: Colors = {
  bg: "#0C0C0B", bgSubtle: "#141413", surface: "#1A1A18", surfaceRaised: "#22221F",
  border: "#2A2A27", borderStrong: "#3A3A36",
  text: "#F3F0E8", textMuted: "#A39F96", textFaint: "#8A857C",
  ink: "#F3F0E8", onInk: "#141413",
  owed: "#4CC38A", owedBg: "#12301F", owe: "#FF7A4D", oweBg: "#3A1C10", settled: "#A39F96",
  accent: "#6E8BFF", danger: "#FF6B62", warningBg: "#3A2E0E",
};

// Text-safe owe/owed (≥4.5:1 on paper and their -Bg fills). Avatars keep the light pastels in both modes.
export const pastels = ["#E8EEDB", "#F6E3D3", "#E1E7F5", "#F1E1EC", "#EFE8D2", "#DDEFEA"];
// Same hues, ~18% on dark surface: covers and category tiles in dark mode.
const pastelsDark = ["#2A3123", "#3A2C22", "#232A3A", "#352632", "#34301F", "#20332F"];

export const fonts = {
  display: "BricolageGrotesque_600SemiBold", // headings + amounts
  dots: "Doto_900Black", // dot-matrix accent: greeting name + hero balance
  sans: "Inter_400Regular",
  sansSemi: "Inter_600SemiBold",
};

export const type = {
  display: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, letterSpacing: -1.2 },
  money: { fontFamily: fonts.dots, fontSize: 44, lineHeight: 52 }, // hero amounts (dot-matrix)
  title1: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.56 },
  title2: { fontFamily: fonts.sansSemi, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  title3: { fontFamily: fonts.sansSemi, fontSize: 17, lineHeight: 22, letterSpacing: -0.17 },
  body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.sansSemi, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  micro: { fontFamily: fonts.sansSemi, fontSize: 11, lineHeight: 14, letterSpacing: 0.66, textTransform: "uppercase" as const },
};
export type TypeVariant = keyof typeof type;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 32 };
export const radius = { sm: 8, md: 14, lg: 24, xl: 32, full: 9999 };

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}

export function usePastels(): string[] {
  return useColorScheme() === "dark" ? pastelsDark : pastels;
}
