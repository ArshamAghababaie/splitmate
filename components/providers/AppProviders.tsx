"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { SWRConfig } from "swr";
import { swrFetcher } from "@/lib/swr";
import { createClient } from "@/lib/supabase/client";
import AppLoading from "@/app/(app)/loading";
import { Sidebar } from "@/components/layout/Sidebar";
import { BottomNav } from "@/components/layout/BottomNav";

export type CurrentUser = { id: string; name: string; email: string };

const UserContext = createContext<CurrentUser>({ id: "", name: "", email: "" });

/** The signed-in user. Only rendered children can call this, and they only
 *  render once the session is known, so `id` is always set. */
export function useCurrentUser() {
  return useContext(UserContext);
}

function toCurrentUser(session: Session | null): CurrentUser | null {
  const u = session?.user;
  if (!u) return null;
  const meta = u.user_metadata ?? {};
  const name =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    "User";
  return { id: u.id, name, email: u.email ?? "" };
}

/**
 * The user is read from the session cookie in the browser rather than on the
 * server, so the (app) pages stay static: Next.js can prefetch them fully and
 * keep them in the client router cache, making tab switches instant. Access
 * control is unchanged: the proxy redirects signed-out requests, and every
 * API route verifies the JWT itself.
 */
export function AppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    const supabase = createClient();
    // Fires INITIAL_SESSION right away (from the cookie, no network unless
    // the token needs a refresh), then on every sign-in/out/refresh.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = toCurrentUser(session);
      if (!next) {
        // Clear whatever session cookies remain before leaving: if the proxy
        // still saw a session it would bounce /login back here in a loop.
        // Deferred: auth calls inside this callback would deadlock.
        setTimeout(() => {
          supabase.auth
            .signOut({ scope: "local" })
            .finally(() => window.location.replace("/login"));
        }, 0);
        return;
      }
      setUser((prev) =>
        prev &&
        prev.id === next.id &&
        prev.name === next.name &&
        prev.email === next.email
          ? prev
          : next,
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <SWRConfig
      value={{
        fetcher: swrFetcher,
        // Cached data renders instantly on tab switches; a background
        // revalidation then refreshes it. Dedupe bursts of identical
        // requests (e.g. two pages mounting the same key back to back).
        dedupingInterval: 4000,
        revalidateOnFocus: true,
        errorRetryCount: 2,
      }}
    >
      <div className="flex min-h-dvh flex-col pb-16 md:pb-0 md:pl-60">
        <Sidebar userId={user?.id ?? ""} userName={user?.name ?? ""} />
        {user ? (
          <UserContext.Provider value={user}>{children}</UserContext.Provider>
        ) : (
          <AppLoading />
        )}
        <BottomNav userId={user?.id ?? ""} userName={user?.name ?? ""} />
      </div>
    </SWRConfig>
  );
}
