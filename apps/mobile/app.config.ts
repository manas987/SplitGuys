import type { ExpoConfig } from "expo/config";
import { type ConfigPlugin, withAndroidManifest, withAppBuildGradle, withDangerousMod } from "expo/config-plugins";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isLocalHost, releaseApiUrl } from "./src/env.ts";

// Cleartext only for the emulator→host loopback, localhost (Metro in dev builds) and, for a local/LAN test build,
// the http API host baked in at prebuild time. Everything else must be https. Allowed hosts: isLocalHost in src/env.ts.
function networkSecurityConfig(apiUrl: string | undefined): string {
  const hosts = new Set(["10.0.2.2", "localhost"]);
  const url = apiUrl ? URL.parse(apiUrl) : null;
  if (url?.protocol === "http:" && isLocalHost(url.hostname)) hosts.add(url.hostname);
  const domains = [...hosts].map((h) => `    <domain includeSubdomains="false">${h}</domain>`).join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
${domains}
  </domain-config>
</network-security-config>
`;
}

// Invite links use the web's APP_ORIGIN (the custom domain); the vercel.app address serves the same site.
// Each host must serve /.well-known/assetlinks.json (apps/web/public) for Android to verify it.
const APP_LINK_HOSTS = ["splitguys.bytesac.com", "split-guys-wine.vercel.app"];

const DEV_SCHEME = "exp+splitguys";

// network_security_config.xml + moves the dev-client scheme out of the main (release) manifest into debug only.
const withNetworkSecurity: ConfigPlugin = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application![0]!;
    app.$["android:networkSecurityConfig"] = "@xml/network_security_config";
    // CAMERA / ACCESS_WIFI_STATE imply required hardware: Play would hide the app from devices without them.
    // Receipts can come from the gallery, so neither is required (hunt #81).
    const m = cfg.modResults.manifest;
    const optional = ["android.hardware.camera", "android.hardware.camera.autofocus", "android.hardware.wifi"];
    m["uses-feature"] = [...(m["uses-feature"] ?? []).filter((f) => !optional.includes(f.$["android:name"] ?? "")),
      ...optional.map((name) => ({ $: { "android:name": name, "android:required": "false" } }) as never)];
    for (const activity of app.activity ?? []) {
      for (const filter of activity["intent-filter"] ?? []) {
        filter.data = filter.data?.filter((d) => d.$["android:scheme"] !== DEV_SCHEME);
      }
    }
    return cfg;
  });
  return withDangerousMod(config, ["android", (cfg) => {
    const main = join(cfg.modRequest.platformProjectRoot, "app/src");
    mkdirSync(join(main, "main/res/xml"), { recursive: true });
    writeFileSync(join(main, "main/res/xml/network_security_config.xml"), networkSecurityConfig(process.env.EXPO_PUBLIC_API_URL));
    const devFilter = `<activity android:name=".MainActivity"><intent-filter><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><category android:name="android.intent.category.BROWSABLE"/><data android:scheme="${DEV_SCHEME}"/></intent-filter></activity>`;
    for (const variant of ["debug", "debugOptimized"]) {
      const file = join(main, variant, "AndroidManifest.xml");
      const xml = readFileSync(file, "utf8");
      if (!xml.includes(DEV_SCHEME)) writeFileSync(file, xml.replace(/(<application[^>]*?)\s*\/>/, `$1>\n    ${devFilter}\n  </application>`));
    }
    return cfg;
  }]);
};

// Release signing from ~/.gradle/gradle.properties (keystore lives outside the repo). Falls back to debug signing with a warning.
const withReleaseSigning: ConfigPlugin = (config) =>
  withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes("SPLITWISE_RELEASE_STORE_FILE")) return cfg;
    g = g.replace("    signingConfigs {\n", `    signingConfigs {
        if (project.hasProperty('SPLITWISE_RELEASE_STORE_FILE')) {
            release {
                storeFile file(SPLITWISE_RELEASE_STORE_FILE)
                storePassword SPLITWISE_RELEASE_STORE_PASSWORD
                keyAlias SPLITWISE_RELEASE_KEY_ALIAS
                keyPassword SPLITWISE_RELEASE_KEY_PASSWORD
            }
        } else {
            logger.warn("WARNING: SPLITWISE_RELEASE_STORE_FILE not set in ~/.gradle/gradle.properties; release APK will be signed with the DEBUG key.")
        }
`);
    g = g.replace(
      /(release \{\n(?:\s*\/\/.*\n)*\s*)signingConfig signingConfigs\.debug/,
      "$1signingConfig signingConfigs.findByName('release') ?: signingConfigs.debug",
    );
    if (!g.includes("findByName('release')")) throw new Error("withReleaseSigning: build.gradle template changed");
    cfg.modResults.contents = g;
    return cfg;
  });

const config: ExpoConfig = {
  name: "SplitGuys",
  slug: "splitguys",
  version: "2.0.0",
  orientation: "portrait",
  scheme: "splitguys",
  userInterfaceStyle: "automatic",
  // Same split-circle mark as the web logo (apps/web/src/components/Logo.tsx).
  icon: "./assets/icon.png",
  android: {
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#F7F5F0" },
    package: "dev.splitguys.app",
    // Google Play: bump on EVERY upload (Play rejects a reused versionCode). See docs/ops/play-store.md.
    versionCode: 2,
    // Android App Links: https://<web host>/join/<code> opens the app. Verified against the web's
    // /.well-known/assetlinks.json (apps/web/public), which must list this signing key's SHA-256.
    intentFilters: [{
      action: "VIEW",
      autoVerify: true,
      data: APP_LINK_HOSTS.map((host) => ({ scheme: "https", host, pathPrefix: "/join/" })),
      category: ["BROWSABLE", "DEFAULT"],
    }],
    // Auth tokens live in expo-secure-store; never back app data up.
    allowBackup: false,
    blockedPermissions: [
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      // Added by expo-secure-store for requireAuthentication, which the app doesn't use.
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
    ],
  },
  ios: { bundleIdentifier: "dev.splitguys.app" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    // Without this prebuild ships Expo's placeholder grid on a white splash, even in dark mode.
    ["expo-splash-screen", {
      image: "./assets/adaptive-icon.png", imageWidth: 200, backgroundColor: "#FFFFFF",
      dark: { image: "./assets/splash-dark.png", backgroundColor: "#0B0B0B" },
    }],
    [
      "expo-image-picker",
      {
        photosPermission: "SplitGuys lets you attach a receipt photo to an expense.",
        cameraPermission: "SplitGuys uses the camera to photograph receipts.",
        microphonePermission: false,
      },
    ],
    "expo-font",
    [
      "expo-build-properties",
      {
        android: {
          // Shipped as an AAB: Play serves each phone only its own ABI, so 32-bit support costs no download size.
          // Local APKs / dev: -PreactNativeArchitectures=arm64-v8a (expo run:android already builds the device ABI only).
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          enablePngCrunchInReleaseBuilds: true,
          // All images go through expo-image; RN <Image> GIF/WebP (Fresco) support is dead weight.
          gifEnabled: false,
          webpEnabled: false,
        },
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

// Production bundles (gradle assembleRelease → expo export:embed, expo export) must target a real https API.
if (process.env.NODE_ENV === "production") {
  releaseApiUrl(process.env.EXPO_PUBLIC_API_URL, process.env.SPLITWISE_LOCAL_BUILD === "1");
}

export default withReleaseSigning(withNetworkSecurity(config));
