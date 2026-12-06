import { SkeletonCard } from "@/components/ui/SkeletonCard";

// Shown instantly while a tab's page segment loads; the page itself then
// renders cached data from SWR and refreshes in the background.
export default function AppLoading() {
  return (
    <div className="flex flex-col" aria-busy="true">
      <div className="sticky top-0 z-20 flex h-[58px] items-center gap-3 border-b-2 border-ink bg-surface px-4">
        <div className="h-5 w-28 animate-pulse rounded bg-surface-alt" />
      </div>
      <div className="flex flex-col gap-3 p-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}
