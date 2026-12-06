import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // setAll is called from Server Components where cookies
            // cannot be set — safe to ignore.
          }
        },
      },
    },
  );
}

export type AuthUser = {
  id: string;
  email: string | undefined;
  user_metadata: Record<string, unknown>;
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Identify the caller from the session JWT. `getClaims()` verifies the token
 * locally (JWKS, cached) when the project uses asymmetric signing keys, so it
 * avoids the Auth-server round-trip that `getUser()` makes on every call.
 * The proxy has already refreshed the session cookie by the time this runs.
 */
export async function getAuthUser(
  supabase: ServerClient,
): Promise<AuthUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : undefined,
    user_metadata: (claims.user_metadata as Record<string, unknown>) ?? {},
  };
}
