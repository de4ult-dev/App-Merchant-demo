import "../../global.css";
import "../i18n";

import {
  ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_600SemiBold, ReadexPro_700Bold, useFonts,
} from "@expo-google-fonts/readex-pro";
import { QueryClientProvider } from "@tanstack/react-query";
import { SplashScreen, Stack, useRouter } from "expo-router";
import { replace } from "../lib/nav";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { queryClient } from "../lib/query";
import { useAuth } from "../state/auth";
import { useSettings } from "../state/settings";
import { colors } from "../theme";
import { LocalNotifications } from "../features/notifications/LocalNotifications";
import { SplashView } from "../ui/SplashView";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_600SemiBold, ReadexPro_700Bold });
  const lang = useSettings((s) => s.lang);
  const settingsReady = useSettings((s) => s.ready);
  const status = useAuth((s) => s.status);
  const merchant = useAuth((s) => s.merchant);

  useEffect(() => {
    useSettings.getState().load();
    useAuth.getState().bootstrap();
  }, []);

  // The guards below already unmount the signed-in screens when the session ends, but on a
  // native stack that removal on its own can leave the navigator with nothing to show, which
  // is the blank white page after "تسجيل خروج". Send the router to the sign-in screen itself,
  // from an effect, so the navigation happens after the guards have been re-rendered.
  const router = useRouter();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === "signedIn") {
      wasSignedIn.current = true;
      return;
    }
    if (status === "signedOut" && wasSignedIn.current) {
      wasSignedIn.current = false;
      replace("/login");
    }
  }, [status, router]);

  const ready = fontsLoaded && settingsReady;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  if (!ready) return null;

  const signedIn = status === "signedIn";
  const dir = lang === "ar" ? "rtl" : "ltr";
  // Android grows a new screen from 85% by default. A plain slide from the reading side's end instead.
  const animation = Platform.OS === "android" ? (lang === "ar" ? "ios_from_left" : "ios_from_right") : "default";

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        {/* Direction follows the app language: no reload, works in Expo Go. */}
        <View style={{ flex: 1, direction: dir, backgroundColor: colors["surface-page"] }} {...(Platform.OS === "web" ? ({ dir } as object) : {})}>
          <StatusBar style="light" />
          {/* Notifications raised by the app itself, on whichever screen is open. Renders nothing. */}
          <LocalNotifications />
          {/* Until the saved session is known, show the splash: rendering the routes now would
              fail their guards and lose a deep link (e.g. a notification opening /phone/123). */}
          {status === "loading" ? <SplashView /> : <Stack screenOptions={{ headerShown: false, animation, contentStyle: { backgroundColor: colors["surface-page"] } }}>
            <Stack.Screen name="index" />
            <Stack.Protected guard={status === "signedOut"} redirectTo="index">
              <Stack.Screen name="login" />
              <Stack.Screen name="otp" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && !merchant} redirectTo="index">
              <Stack.Screen name="register" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && !!merchant} redirectTo="index">
              <Stack.Screen name="review" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="phone/[id]" />
              <Stack.Screen name="compare" />
              <Stack.Screen name="search" />
              <Stack.Screen name="changes" />
              <Stack.Screen name="notifications" />
              <Stack.Screen name="edit-shop" />
              <Stack.Screen name="offers" />
              <Stack.Screen name="post/new" options={{ presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } }} />
              <Stack.Screen name="close/[id]" options={{ presentation: "transparentModal", animation: "fade" }} />
              <Stack.Screen name="chat/[id]" />
              <Stack.Screen name="room" />
              <Stack.Screen name="rules" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
              <Stack.Screen name="news/[id]" />
              <Stack.Screen name="my-offers" />
              <Stack.Screen name="following" />
              <Stack.Screen name="saved" />
              <Stack.Screen name="shop" />
              <Stack.Screen name="notification-settings" />
              <Stack.Screen name="contact" />
              <Stack.Screen name="support" />
            </Stack.Protected>
          </Stack>}
        </View>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
