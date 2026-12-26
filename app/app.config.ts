import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json holds the config; this adds what depends on the build's environment.
 * Android blocks plain http in release builds, so it is allowed only when the build points at
 * an http:// server (a test APK talking to a laptop). Builds for a real https server keep it off.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "";
  return {
    ...(config as ExpoConfig),
    plugins: [
      ...(config.plugins ?? []),
      ["expo-build-properties", { android: { usesCleartextTraffic: apiUrl.startsWith("http://") } }],
    ],
  };
};
