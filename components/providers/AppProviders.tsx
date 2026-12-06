"use client";

import { createContext, useContext } from "react";
import { SWRConfig } from "swr";
import { swrFetcher } from "@/lib/swr";

type CurrentUser = { id: string; name: string };

const UserContext = createContext<CurrentUser>({ id: "", name: "" });

/** The signed-in user, resolved once on the server by the (app) layout. */
export function useCurrentUser() {
  return useContext(UserContext);
}

export function AppProviders({
  userId,
  userName,
  children,
}: {
  userId: string;
  userName: string;
  children: React.ReactNode;
}) {
  return (
    <UserContext.Provider value={{ id: userId, name: userName }}>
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
        {children}
      </SWRConfig>
    </UserContext.Provider>
  );
}
