export class FetchError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/**
 * fetch + JSON that throws a FetchError (with the API's `error` message when
 * there is one) on a non-2xx response, so callers can't mistake a failure
 * for an empty result.
 */
export async function fetchJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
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
