import { Block } from "@/components/hub/skeleton";

/** Mirrors the one-screen Lead Lifecycle: header, KPI ribbon, then the tab rail beside the stage columns. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading prospects" className="viewport-page flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between gap-4">
        <Block className="h-7 w-64" />
        <Block className="h-9 w-72 max-[680px]:hidden" />
      </div>

      <Block className="h-[58px] shrink-0" />

      <div className="flex min-h-0 flex-1 gap-3 max-[900px]:flex-col">
        <Block className="w-[212px] shrink-0 max-[900px]:h-11 max-[900px]:w-auto" />
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <div className="grid h-full min-w-[1080px] grid-cols-6 gap-3">
            {Array.from({ length: 6 }, (_, col) => (
              <div key={col} className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-2 p-2.5">
                <Block className="h-5 w-24" />
                {Array.from({ length: 3 - (col % 2) }, (_, i) => (
                  <Block key={i} className="h-[76px] w-full" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
