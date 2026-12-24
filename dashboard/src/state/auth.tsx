import { useQueryClient } from "@tanstack/react-query";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { onSignedOut } from "../api/client";
import { auth } from "../api/endpoints";
import { tokens } from "../api/tokens";
import type { Permission, Session, User } from "../api/types";

type Status = "loading" | "signedOut" | "signedIn";
type Ctx = {
  status: Status;
  user: User | null;
  signIn: (s: Session) => void;
  signOut: () => void;
  /** A super admin may do everything; an admin only what was granted. */
  can: (p: Permission) => boolean;
};

const AuthContext = createContext<Ctx | null>(null);

export const isAdmin = (u: User | null | undefined) => u?.role === "admin" || u?.role === "super_admin";

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>(tokens.access ? "loading" : "signedOut");

  const signOut = useCallback(() => {
    const refresh = tokens.refresh;
    if (tokens.access) auth.logout(refresh).catch(() => undefined);
    tokens.clear();
    setUser(null);
    setStatus("signedOut");
    qc.clear();
  }, [qc]);

  useEffect(() => {
    onSignedOut(() => {
      setUser(null);
      setStatus("signedOut");
      qc.clear();
    });
    if (!tokens.access) return;
    auth
      .me()
      .then(({ user }) => {
        if (!isAdmin(user)) {
          tokens.clear();
          setStatus("signedOut");
          return;
        }
        setUser(user);
        setStatus("signedIn");
      })
      .catch(() => {
        // Offline at start-up: stay signed out rather than show pages that can't load.
        setStatus("signedOut");
      });
  }, [qc]);

  const value = useMemo<Ctx>(
    () => ({
      status,
      user,
      signIn: (s) => {
        tokens.set({ access: s.accessToken, refresh: s.refreshToken });
        setUser(s.user);
        setStatus("signedIn");
      },
      signOut,
      can: (p) => user?.role === "super_admin" || !!user?.permissions.includes(p),
    }),
    [status, user, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
