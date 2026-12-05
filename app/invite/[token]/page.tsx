import { createAdminClient } from "@/lib/supabase/admin";
import { Receipt } from "lucide-react";
import Link from "next/link";
import GoogleSignInButton from "./GoogleSignInButton";

type InviteData = {
  /** null for a friend invite (not tied to a group) */
  groupName: string | null;
  invitedByName: string;
  email: string;
};

async function getInvitation(
  token: string,
): Promise<InviteData | null | "expired"> {
  // Visitors here are signed out, so RLS would hide the invitation, group and
  // inviter. Read them server-side with the service role, scoped to this token.
  const supabase = createAdminClient();

  const { data: invitation, error } = await supabase
    .from("invitations")
    .select("id, email, group_id, invited_by, expires_at, accepted_at")
    .eq("token", token)
    .is("accepted_at", null)
    .single();

  if (error || !invitation) return null;

  if (new Date(invitation.expires_at) < new Date()) return "expired";

  const [{ data: group }, { data: inviter }] = await Promise.all([
    invitation.group_id
      ? supabase
          .from("groups")
          .select("name")
          .eq("id", invitation.group_id)
          .single()
      : Promise.resolve({ data: null }),
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", invitation.invited_by)
      .single(),
  ]);

  return {
    groupName: invitation.group_id ? (group?.name ?? "a group") : null,
    invitedByName: inviter?.full_name ?? "Someone",
    email: invitation.email,
  };
}

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await getInvitation(token);

  if (!result) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-6 bg-bg">
        <div className="w-full max-w-sm">
          <div className="rounded-xl border-2 border-ink bg-surface px-6 py-8 shadow-[4px_4px_0px_#0D0D0D] text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-lg border-2 border-ink bg-negative/10 shadow-[2px_2px_0px_#0D0D0D]">
              <Receipt size={32} className="text-negative" />
            </div>
            <h1 className="font-display text-2xl font-bold text-ink mb-2">
              Invitation Not Found
            </h1>
            <p className="text-sm text-ink/70 mb-6">
              This invitation link is invalid or has already been used.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-lg border-2 border-ink bg-primary px-4 py-3 text-sm font-semibold text-ink shadow-[4px_4px_0px_#0D0D0D] transition-all duration-150 hover:shadow-[2px_2px_0px_#0D0D0D] hover:translate-x-0.5 hover:translate-y-0.5 active:shadow-none active:translate-x-1 active:translate-y-1"
            >
              Go to app
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (result === "expired") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-6 bg-bg">
        <div className="w-full max-w-sm">
          <div className="rounded-xl border-2 border-ink bg-surface px-6 py-8 shadow-[4px_4px_0px_#0D0D0D] text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-lg border-2 border-ink bg-negative/10 shadow-[2px_2px_0px_#0D0D0D]">
              <Receipt size={32} className="text-negative" />
            </div>
            <h1 className="font-display text-2xl font-bold text-ink mb-2">
              Invitation Expired
            </h1>
            <p className="text-sm text-ink/70 mb-6">
              This invitation link has expired. Ask to be re-invited.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-lg border-2 border-ink bg-primary px-4 py-3 text-sm font-semibold text-ink shadow-[4px_4px_0px_#0D0D0D] transition-all duration-150 hover:shadow-[2px_2px_0px_#0D0D0D] hover:translate-x-0.5 hover:translate-y-0.5 active:shadow-none active:translate-x-1 active:translate-y-1"
            >
              Go to app
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 bg-bg">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-8 rounded-xl border-2 border-ink bg-primary/20 px-6 py-8 shadow-[4px_4px_0px_#0D0D0D]">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center">
            {/* <Receipt size={32} className="text-ink" /> */}
            <img
              src="/icons/icon-192.png"
              alt="SplitMate"
              className="mx-auto h-16 w-16 rounded-lg border-2 border-ink shadow-[2px_2px_0px_#0D0D0D]"
            />
          </div>
          <h1 className="font-display text-[28px] font-bold text-ink">
            You&apos;ve been added!
          </h1>
          <p className="mt-3 text-sm text-ink/80">
            <span className="font-semibold">{result.invitedByName}</span> has
            {result.groupName ? (
              <>
                {" "}added you to{" "}
                <span className="font-semibold">
                  &ldquo;{result.groupName}&rdquo;
                </span>
              </>
            ) : (
              <> added you as a friend on SplitMate</>
            )}
          </p>
          <p className="mt-1 text-sm text-ink/70">
            Sign in to see your shared expenses and balance.
          </p>
        </div>

        <GoogleSignInButton />
      </div>
    </div>
  );
}
