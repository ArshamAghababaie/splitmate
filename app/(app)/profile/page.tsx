import { getCurrentUser, getDisplayName } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ProfileContent } from "./profile-content";

export default async function ProfilePage() {
  const user = await getCurrentUser();

  if (!user) redirect("/login");

  const name = getDisplayName(user, "User");
  const email = user.email ?? "";

  return (
    <ProfileContent
      userId={user.id}
      userName={name}
      userEmail={email}
    />
  );
}
