import { getCurrentUser, getDisplayName } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { DashboardContent } from "./dashboard-content";

export default async function DashboardPage() {
  const user = await getCurrentUser();

  if (!user) redirect("/login");

  const name = getDisplayName(user, "User");

  return <DashboardContent userId={user.id} userName={name} />;
}
