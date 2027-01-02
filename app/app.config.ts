import type { ConfigContext, ExpoConfig } from "expo/config";

// The app has no Node types; this file alone runs on Node.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { existsSync } = require("fs") as { existsSync(path: string): boolean };

/**
 * app.json holds the config; this adds what depends on the build's environment.
 * Android blocks plain http in release builds, so it is allowed only when the build points at
 * an http:// server (a test APK talking to a laptop). Builds for a real https server keep it off.
 * SOUQ_EAS_PROJECT_ID and SOUQ_EAS_OWNER build under another Expo account; the build server gets
 * the same id from EAS.
 * google-services.json comes from Firebase; without it the app builds, but gets no push.
 */
export default ({ config, projectRoot }: ConfigContext): ExpoConfig => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "";
  const projectId = process.env.SOUQ_EAS_PROJECT_ID ?? process.env.EAS_BUILD_PROJECT_ID ?? config.extra?.eas?.projectId;
  const googleServices = "./google-services.json";
  return {
    ...(config as ExpoConfig),
    owner: process.env.SOUQ_EAS_OWNER ?? config.owner,
    android: { ...config.android, ...(existsSync(`${projectRoot}/${googleServices}`) ? { googleServicesFile: googleServices } : {}) },
    extra: { ...config.extra, eas: { ...config.extra?.eas, projectId } },
    plugins: [
      ...(config.plugins ?? []),
      ["expo-build-properties", { android: { usesCleartextTraffic: apiUrl.startsWith("http://") } }],
    ],
  };
};
