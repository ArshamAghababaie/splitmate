import { mutate } from "swr";

export class FetchError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Default SWR fetcher: GET JSON, throw on non-2xx so SWR keeps stale data. */
export async function swrFetcher<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // non-JSON error body
    }
    throw new FetchError(message, res.status);
  }
  return res.json();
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
