import { mutate } from "swr";
import { FetchError, fetchJSON } from "@/lib/api";

export { FetchError };

/** Default SWR fetcher: GET JSON, throw on non-2xx so SWR keeps stale data. */
export function swrFetcher<T>(url: string): Promise<T> {
  return fetchJSON<T>(url);
}

/**
 * Revalidate every cached API response. Call after any write (expense,
 * settlement, group or member change): balances, group lists and activity
 * all depend on each other, so refreshing everything is the safe default.
 * Pages already on screen keep showing their data while it refreshes.
 */
export function revalidateAll() {
  return mutate(
    (key) => typeof key === "string" && key.startsWith("/api/"),
    undefined,
    { revalidate: true },
  );
}
