"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PanelRightClose, PanelRightOpen } from "lucide-react";

/** Shows or hides a mailbox reading pane by replacing the URL; `href` is server-built for the opposite mode. */
export function MailboxPaneToggle({ visible, href, controlsId }: { visible: boolean; href: string; controlsId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const label = visible ? "Hide reading pane" : "Show reading pane";
  const Icon = visible ? PanelRightClose : PanelRightOpen;
  return (
    <button
      type="button"
      aria-expanded={visible}
      aria-controls={controlsId}
      disabled={pending}
      title={label}
      onClick={() => startTransition(() => router.replace(href, { scroll: false }))}
      className="relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-border-strong bg-card px-3 py-2 text-xs font-semibold hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-progress disabled:opacity-60 max-[800px]:px-2 max-[800px]:py-1.5"
    >
      <Icon size={14} aria-hidden="true" />
      <span className="max-[640px]:sr-only">{label}</span>
    </button>
  );
}
