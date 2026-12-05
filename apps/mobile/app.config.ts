import type { ExpoConfig } from "expo/config";
import { type ConfigPlugin, withAndroidManifest, withAppBuildGradle, withDangerousMod } from "expo/config-plugins";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { releaseApiUrl } from "./src/env.ts";

// Cleartext only for the emulator→host loopback and localhost; everything else must be https.
// Keep in sync with CLEARTEXT_HOSTS in src/env.ts.
const NETWORK_SECURITY_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">10.0.2.2</domain>
    <domain includeSubdomains="false">localhost</domain>
  </domain-config>
</network-security-config>
`;

const DEV_SCHEME = "exp+splitwise";

// network_security_config.xml + moves the dev-client scheme out of the main (release) manifest into debug only.
const withNetworkSecurity: ConfigPlugin = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application![0]!;
    app.$["android:networkSecurityConfig"] = "@xml/network_security_config";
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
    writeFileSync(join(main, "main/res/xml/network_security_config.xml"), NETWORK_SECURITY_CONFIG);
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
  name: "Splitwise",
  slug: "splitwise",
  version: "1.0.0",
  orientation: "portrait",
  scheme: "splitwise",
  userInterfaceStyle: "automatic",
  android: {
    package: "dev.splitwise.app",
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
    [
      "expo-build-properties",
      {
        android: {
          // arm64 covers essentially all current phones and the Apple Silicon emulator.
          buildArchs: ["arm64-v8a"],
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          enablePngCrunchInReleaseBuilds: true,
          // Compress .so files in the APK: ~2x smaller download; libs are extracted at install.
          useLegacyPackaging: true,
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
