import { getCurrentUser, getDisplayName } from "@/lib/supabase/server";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";
import { AppProviders } from "@/components/providers/AppProviders";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const userId = user?.id ?? "";
  const userName = user ? getDisplayName(user, "there") : "there";

  return (
    <AppProviders userId={userId} userName={userName}>
      <div className="flex min-h-dvh flex-col pb-16 md:pb-0 md:pl-60">
        <Sidebar userId={userId} userName={userName} />
        {children}
        <BottomNav userId={userId} userName={userName} />
      </div>
    </AppProviders>
  );
}
