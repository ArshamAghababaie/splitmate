/**
 * Absolute origin (e.g. https://splitmate.vercel.app) for links the user
 * shares, such as invite links. Taken from the request so it is right on
 * production, Vercel previews and localhost alike; NEXT_PUBLIC_SITE_URL is
 * only a fallback.
 */
export function siteOrigin(request: Request): string {
  try {
    return new URL(request.url).origin;
  } catch {
    return (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  }
}
