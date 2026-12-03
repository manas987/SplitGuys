import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Splitwise",
  slug: "splitwise",
  version: "1.0.0",
  orientation: "portrait",
  scheme: "splitwise",
  userInterfaceStyle: "automatic",
  android: { package: "dev.splitwise.app" },
  ios: { bundleIdentifier: "dev.splitwise.app" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    [
      "expo-image-picker",
      {
        photosPermission: "Splitwise lets you attach a receipt photo to an expense.",
        cameraPermission: "Splitwise uses the camera to photograph receipts.",
        microphonePermission: false,
      },
    ],
    "expo-font",
  ],
  experiments: { typedRoutes: true },
};

export default config;
