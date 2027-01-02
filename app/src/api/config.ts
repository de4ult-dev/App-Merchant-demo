import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Where the backend lives.
 * 1. EXPO_PUBLIC_API_URL in app/.env wins (e.g. a deployed server).
 * 2. The hosted web copy passes /api on to the server (vercel.json), so it asks its own address.
 * 3. Otherwise, in development, the app talks to port 4000 on the same laptop that runs
 *    `npx expo start`: the phone already knows that laptop's address from Expo.
 */
function guessBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (Platform.OS === "web" && !__DEV__) return window.location.origin;
  const hostUri = Constants.expoConfig?.hostUri ?? "";
  const host = hostUri.split(":")[0];
  if (host) return `http://${host}:4000`;
  if (Platform.OS === "android") return "http://10.0.2.2:4000"; // Android emulator → laptop
  return "http://localhost:4000";
}

export const API_URL = guessBaseUrl();
