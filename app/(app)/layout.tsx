import { AppProviders } from "@/components/providers/AppProviders";

// Deliberately reads no cookies/headers: that keeps every tab static, so
// Next.js prefetches it fully and tab switches need no server round-trip.
// The signed-in user is resolved in the browser by AppProviders.
export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppProviders>{children}</AppProviders>;
}
