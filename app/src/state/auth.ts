import { create } from "zustand";

import { ApiError, setSignedOutHandler } from "../api/client";
import { auth, merchants } from "../api/endpoints";
import { tokens } from "../api/tokens";
import { closeSocket } from "../realtime/socket";
import type { MyMerchant, User } from "../api/types";
import { queryClient } from "../lib/query";

type Status = "loading" | "signedOut" | "signedIn";

interface AuthState {
  status: Status;
  user: User | null;
  /** null = signed in but no shop profile yet (go to 15). */
  merchant: MyMerchant | null;
  /** The number entered on login, kept for the OTP step. */
  pendingMobile: string | null;
  bootstrap: () => Promise<void>;
  setPendingMobile: (m: string | null) => void;
  signIn: (access: string, refresh: string, user: User) => Promise<void>;
  refreshMerchant: () => Promise<MyMerchant | null>;
  signOut: () => Promise<void>;
}

async function loadMerchant(): Promise<MyMerchant | null> {
  try {
    return await merchants.me();
  } catch (e) {
    // A brand new account has no shop profile (404), and a buyer account is not a merchant (403).
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  }
}

export const useAuth = create<AuthState>((set, get) => ({
  status: "loading",
  user: null,
  merchant: null,
  pendingMobile: null,

  bootstrap: async () => {
    const { access } = await tokens.load();
    if (!access) return set({ status: "signedOut" });
    try {
      const me = await auth.me();
      const merchant = await loadMerchant();
      set({ status: "signedIn", user: me.user, merchant });
    } catch (e) {
      // Offline at launch: keep the session, the screens will show retry states.
      if (e instanceof ApiError && e.status === 0) return set({ status: "signedIn" });
      await tokens.clear();
      set({ status: "signedOut", user: null, merchant: null });
    }
  },

  setPendingMobile: (m) => set({ pendingMobile: m }),

  signIn: async (access, refresh, user) => {
    await tokens.save(access, refresh);
    // A socket built before this moment carried no token and was refused by the server, which does
    // not retry it. Drop it so the next listener opens one with this session's token.
    closeSocket();
    const merchant = await loadMerchant();
    set({ status: "signedIn", user, merchant, pendingMobile: null });
  },

  refreshMerchant: async () => {
    const merchant = await loadMerchant();
    set({ merchant });
    return merchant;
  },

  signOut: async () => {
    const r = tokens.refresh;
    try {
      await auth.logout(r).catch(() => undefined);
    } finally {
      // The session is over on this device whatever the server said: clear it even if the
      // revoke call or the storage write throws, so the app can never stay half signed in.
      await tokens.clear().catch(() => undefined);
      closeSocket();
      set({ status: "signedOut", user: null, merchant: null, pendingMobile: null });
      // The next account on this phone must not see this one's chats or counts.
      queryClient.clear();
    }
  },
}));

setSignedOutHandler(() => useAuth.setState({ status: "signedOut", user: null, merchant: null }));

/** Where a signed-in merchant belongs right now. */
export function homeFor(merchant: MyMerchant | null): "/register" | "/review" | "/messages" {
  if (!merchant) return "/register";
  if (merchant.merchant.status !== "approved") return "/review";
  //: the chats are the heart of the app, so that is where a merchant lands.
  return "/messages";
}
