import { Redirect } from "expo-router";

import { homeFor, useAuth } from "../state/auth";
import { SplashView } from "../ui/SplashView";

/** Screen 12 · Splash: sends the merchant where he belongs once the session is known. */
export default function Index() {
  const status = useAuth((s) => s.status);
  const merchant = useAuth((s) => s.merchant);
  if (status === "signedOut") return <Redirect href="/login" />;
  if (status === "signedIn") return <Redirect href={homeFor(merchant)} />;
  return <SplashView />;
}
