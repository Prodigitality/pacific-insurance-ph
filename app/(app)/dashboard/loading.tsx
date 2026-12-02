import { Block, CardSkeleton } from "@/components/hub/skeleton";

/**
 * The dashboard is force-dynamic and fans out seven queries, so without a
 * boundary the router sits on the previous screen with no sign it is working.
 * This mirrors the real one-screen composition — header, the at-a-glance card,
 * revenue, then the work card (tab list beside its panel) filling the rest;
 * recent activity lives in a drawer — so the layout does not jump when data lands.
 */

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="viewport-page flex h-full min-h-0 flex-col overflow-y-auto">
      <div className="mb-[18px] shrink-0">
        <Block className="h-7 w-64" />
        <Block className="mt-2 h-4 w-96 max-w-full" />
      </div>

      <Block className="mb-4 h-[116px] shrink-0" />
      <Block className="mb-4 h-[132px] shrink-0" />

      <div className="grid min-h-[320px] flex-1 grid-cols-[220px_1fr] gap-4 overflow-hidden max-[900px]:grid-cols-1 max-[900px]:grid-rows-[auto_minmax(0,1fr)]">
        <Block className="h-full max-[900px]:h-11" />
        <CardSkeleton rows={6} />
      </div>
    </div>
  );
}
