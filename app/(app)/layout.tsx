import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const userName =
    user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? "there";

  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0 md:pl-60">
      <Sidebar userId={user?.id ?? ""} userName={userName} />
      {children}
      <BottomNav userId={user?.id ?? ""} userName={userName} />
    </div>
  );
}
