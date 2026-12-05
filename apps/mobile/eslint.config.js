// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*", "android/*", "ios/*"] },
  {
    rules: {
      // Metro doesn't tree-shake the barrel: importing it ships all ~2k icons.
      "no-restricted-imports": ["error", { paths: [{ name: "lucide-react-native", message: 'Import per icon: "lucide-react-native/icons/<name>".' }] }],
    },
  },
]);
