import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { avColor, initials } from "@/lib/format";
import type { Tone } from "./tone";
import { I, type IconName } from "./icons";

/* ---------- Tone → utility-class maps (static so Tailwind keeps them) ---------- */
export const TONE_TEXT: Record<Tone, string> = {
  red: "text-red",
  amber: "text-amber",
  blue: "text-blue",
  violet: "text-violet",
  green: "text-green",
  slate: "text-slate",
};
/** Badge / soft chip: tinted bg + colour + border. */
export const TONE_BADGE: Record<Tone, string> = {
  green: "bg-green-soft text-green border-green-border",
  amber: "bg-amber-soft text-amber border-amber-border",
  red: "bg-red-soft text-red border-red-border",
  blue: "bg-blue-soft text-blue border-blue-border",
  violet: "bg-violet-soft text-violet border-violet-border",
  slate: "bg-slate-soft text-slate border-transparent",
};
/** Soft icon tile: tinted bg + colour. */
export const TONE_SOFT: Record<Tone, string> = {
  green: "bg-green-soft text-green",
  amber: "bg-amber-soft text-amber",
  red: "bg-red-soft text-red",
  blue: "bg-blue-soft text-blue",
  violet: "bg-violet-soft text-violet",
  slate: "bg-slate-soft text-slate",
};
/** Solid icon tile: solid bg + white. */
export const TONE_SOLID: Record<Tone, string> = {
  green: "bg-green text-white",
  amber: "bg-amber text-white",
  red: "bg-red text-white",
  blue: "bg-blue text-white",
  violet: "bg-violet text-white",
  slate: "bg-slate text-white",
};
/** Alert-card surface: tinted bg + border. */
export const TONE_ALERT: Record<Tone, string> = {
  green: "bg-green-soft border-green-border",
  amber: "bg-amber-soft border-amber-border",
  red: "bg-red-soft border-red-border",
  blue: "bg-blue-soft border-blue-border",
  violet: "bg-violet-soft border-violet-border",
  slate: "bg-slate-soft border-transparent",
};

/* ---------- Shared form-control styles ---------- */
/** Standard text input / select (drawers, forms, screens). */
export const INPUT =
  "h-9 w-full rounded-md border border-border-strong bg-card px-3 text-[13.5px] outline-none transition-colors focus:border-brand focus:ring-[3px] focus:ring-brand/20";
/** Standard textarea. */
export const AREA =
  "w-full rounded-md border border-border-strong bg-card px-3 py-2.5 text-[13px] leading-relaxed outline-none focus:border-brand";
/** Inline filter select. */
export const SEL =
  "h-9 rounded-md border border-border-strong bg-card px-2.5 text-[12.5px] outline-none focus:border-brand";
/** Compact variant of `SEL` for dense widget headers. */
export const SEL_SM =
  "h-8 rounded-md border border-border-strong bg-card px-2 text-[12.5px] outline-none focus:border-brand";

/* ---------- Form field wrapper ---------- */
/** Uppercase field label + control (+ optional hint), used across drawers and forms. */
export function Field({
  label,
  required,
  hint,
  error,
  children,
  className,
  htmlFor,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  /** Why this field blocks the form's action; shown in place of the hint. */
  error?: string;
  children: ReactNode;
  className?: string;
  /** Id of the control this label names (makes it reachable by accessible name). */
  htmlFor?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.05em] text-subtle">
        {label} {required && <span className="text-red">*</span>}
      </label>
      {children}
      {error ? (
        <div className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-amber">
          <I.alertTri size={12} aria-hidden className="shrink-0" /> {error}
        </div>
      ) : (
        hint && <div className="mt-1 text-[11.5px] text-faint">{hint}</div>
      )}
    </div>
  );
}

/* ---------- Stat strip ---------- */
export interface Stat {
  val: ReactNode;
  label: string;
  /** Inline CSS colour for the value (used by callers with computed colours). */
  color?: string;
  /** Utility class for the value (e.g. "text-brand"). */
  cls?: string;
  /** Optional footer content below the label (progress bars etc.). */
  extra?: ReactNode;
}

/** The four-up (or three-up) headline-number strip shown under a PageHead. */
export function StatStrip({
  stats,
  size = "lg",
  cols = 4,
  className,
}: {
  stats: Stat[];
  /** `lg` (22px value, list screens) or `sm` (19px value, dense screens). */
  size?: "sm" | "lg";
  cols?: 3 | 4;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-3",
        cols === 4 ? "grid-cols-4 max-[900px]:grid-cols-2" : "grid-cols-3",
        className,
      )}
    >
      {stats.map((s, i) =>
        size === "lg" ? (
          <div key={i} className="rounded-lg border border-border bg-card px-4 py-3.5 shadow-sm">
            <div
              className={cn("text-[22px] font-[760] leading-none tracking-[-0.02em] tabular-nums", s.cls)}
              style={{ color: s.color }}
            >
              {s.val}
            </div>
            <div className="mt-1.5 text-[12.5px] font-[550] text-muted-foreground">{s.label}</div>
            {s.extra}
          </div>
        ) : (
          <div key={i} className="rounded-md border border-border bg-card px-4 py-3">
            <div className={cn("text-[19px] font-bold tabular-nums", s.cls)} style={{ color: s.color }}>
              {s.val}
            </div>
            <div className="text-[11.5px] font-semibold text-subtle">{s.label}</div>
            {s.extra}
          </div>
        ),
      )}
    </div>
  );
}

const GLANCE_COLS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4 max-[900px]:grid-cols-2",
  5: "grid-cols-5 max-[1100px]:grid-cols-3 max-[700px]:grid-cols-2",
};

/**
 * The dashboard's glance figures (22px number over a 12px label, hairline dividers) as the top band
 * of a list card, so the counts read as a summary of the list beneath. Cell hairlines are drawn per
 * cell, so a partly filled last row on narrow screens shows no grey gaps.
 */
export function GlanceBand({ stats }: { stats: Stat[] }) {
  return (
    <div className={cn("grid shrink-0 border-b border-border-soft", GLANCE_COLS[stats.length] ?? "grid-cols-[repeat(auto-fit,minmax(160px,1fr))]")}>
      {stats.map((s) => (
        <div key={s.label} className="px-4 py-3.5 shadow-[1px_0_0_var(--border-soft),0_1px_0_var(--border-soft)]">
          <div className={cn("text-[22px] font-[760] leading-none tracking-[-0.02em] tabular-nums", s.cls)} style={{ color: s.color }}>
            {s.val}
          </div>
          <div className="mt-1.5 text-[12px] font-[550] text-muted-foreground">{s.label}</div>
          {s.extra}
        </div>
      ))}
    </div>
  );
}

/* ---------- Avatar ---------- */
export function Avatar({
  name,
  size = 28,
  color,
}: {
  name: string;
  size?: number;
  color?: string;
}) {
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full font-bold tracking-tight text-white"
      style={{
        width: size,
        height: size,
        background: color ?? avColor(name),
        fontSize: size * 0.4,
      }}
    >
      {initials(name)}
    </div>
  );
}

/* ---------- Status badge ---------- */
const STATUS_TONE: Record<string, Tone> = {
  "Awaiting Payment": "amber",
  "Missing Documents": "red",
  "Missing Requirements": "red",
  "Under Review": "blue",
  Approved: "green",
  "Notice Sent": "blue",
  "In Progress": "violet",
  Overdue: "red",
  "Additional Documents Required": "red",
  "Awaiting Response": "amber",
  "Policy Issued": "green",
  Active: "green",
  "At Risk": "amber",
  New: "blue",
  /* DB workflow statuses (0005_operations.sql) */
  Pending: "slate",
  Expired: "red",
  Renewed: "green",
  Cancelled: "slate",
  Lapsed: "red",
  Upcoming: "blue",
  "Notice Received": "violet",
  "Reminder Sent": "blue",
  Paid: "green",
  "Grace Period": "amber",
  "Reinstatement Required": "red",
  Draft: "slate",
  "Documents Pending": "red",
  Submitted: "amber",
  "Pending Review": "blue",
  "Compliance Required": "red",
  Rejected: "red",
  Credited: "green",
  Closed: "slate",
  Verified: "green",
  Received: "blue",
  Complete: "green",
  "In review": "blue",
  Missing: "red",
  "Not initialized": "slate",
  Awaiting: "amber",
  Requested: "violet",
  "Follow-up": "amber",
};

/** Tone-tinted rounded pill; the base shape behind every status/stage chip. */
export function Pill({
  tone = "slate",
  size = "md",
  dot,
  className,
  children,
}: {
  tone?: Tone;
  /** `md` (22px, list rows) or `sm` (20px, dense tables/cards). */
  size?: "sm" | "md";
  /** Leading colour dot. */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border font-[650]",
        size === "md" ? "h-[22px] gap-1.5 px-2.5 text-[11.5px]" : "h-[20px] gap-1 px-2 text-[11px]",
        TONE_BADGE[tone],
        className,
      )}
    >
      {dot && <span className={cn("rounded-full bg-current", size === "md" ? "size-1.5" : "size-1")} />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <Pill tone={STATUS_TONE[status] ?? "slate"} dot>
      {status}
    </Pill>
  );
}

/* ---------- Due-date cell ---------- */
export function DueCell({ days, label }: { days: number; label?: string }) {
  let cls = "text-muted-foreground font-medium";
  let text = label ?? `In ${days} days`;
  if (days < 0) {
    cls = "text-red font-semibold";
    text = days === -1 ? "1 day overdue" : `${Math.abs(days)} days overdue`;
  } else if (days === 0) {
    cls = "text-amber font-semibold";
    text = "Due today";
  } else if (days <= 5) {
    cls = "text-amber font-semibold";
    text = `In ${days} day${days > 1 ? "s" : ""}`;
  }
  return (
    <span className={cn("inline-flex items-center gap-1.5", cls)}>
      <span className="size-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}

/* ---------- Card shell + button ---------- */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-lg border border-border bg-card shadow-sm", className)}>
      {children}
    </div>
  );
}

export function CountPill({ children }: { children: ReactNode }) {
  return (
    <span className="grid h-5 min-w-[21px] place-items-center rounded-full bg-surface-3 px-[7px] text-[11.5px] font-bold text-muted-foreground">
      {children}
    </span>
  );
}

export function CardHead({
  icon,
  iconName,
  title,
  count,
  action,
}: {
  icon?: LucideIcon;
  iconName?: IconName;
  title: ReactNode;
  count?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = icon ?? (iconName ? I[iconName] : undefined);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border-soft px-[18px] py-[15px]">
      <h3 className="flex items-center gap-2.5 whitespace-nowrap text-[14.5px] font-[650] tracking-[-0.01em]">
        {Icon && <Icon size={17} className="text-muted-foreground" />}
        {title}
        {count != null && <CountPill>{count}</CountPill>}
      </h3>
      {action}
    </div>
  );
}

export function CardLink({
  children,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold text-brand-hover hover:text-brand"
      {...props}
    >
      {children}
    </button>
  );
}

type BtnProps = ComponentProps<"button"> & {
  variant?: "default" | "primary" | "ghost";
  size?: "md" | "sm";
};
export function Btn({
  variant = "default",
  size = "md",
  className,
  children,
  ...props
}: BtnProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border font-semibold transition-colors",
        "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:shadow-none",
        size === "md" ? "h-9 px-3.5 text-[13px]" : "h-[30px] rounded-sm px-2.5 text-[12.5px]",
        variant === "default" &&
          "border-border-strong bg-card text-foreground hover:border-faint hover:bg-hover disabled:opacity-50 disabled:hover:border-border-strong disabled:hover:bg-card",
        // A blocked primary must not read as available: drop the brand fill entirely rather than
        // dimming it, so "Create" next to a "Still needed" list is unmistakably off. `aria-disabled`
        // gets the same look for a blocked action that stays clickable to explain itself (the
        // wizard's Create jumps to the first missing field).
        variant === "primary" &&
          "border-transparent bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(4,120,87,0.25)] hover:bg-brand-hover disabled:border-border disabled:bg-surface-3 disabled:text-subtle disabled:hover:bg-surface-3 aria-disabled:border-border aria-disabled:bg-surface-3 aria-disabled:text-subtle aria-disabled:shadow-none aria-disabled:hover:bg-surface-3 aria-disabled:hover:text-muted-foreground",
        variant === "ghost" && "border-transparent bg-transparent hover:bg-hover disabled:opacity-50 disabled:hover:bg-transparent",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------- Draft / mock-only badge ---------- */
/** Marks a section that is not wired to live data yet. */
export function DraftBadge() {
  return (
    <span
      title="Static draft — mock data only, not wired to live data yet."
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-border bg-amber-soft px-2.5 py-[3px] text-[11px] font-[650] text-amber"
    >
      <span className="size-1.5 rounded-full bg-current" />
      Draft · mock data
    </span>
  );
}

/* ---------- Page header ---------- */
/** Standard screen header: icon tile + title + sub + right actions. */
export function PageHead({
  icon,
  iconName,
  title,
  sub,
  actions,
}: {
  icon?: LucideIcon;
  iconName?: IconName;
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  const Icon = icon ?? (iconName ? I[iconName] : undefined);
  return (
    <div className="mb-[18px] flex items-end justify-between gap-4">
      <div>
        <h1 className="flex flex-wrap items-center gap-x-[11px] gap-y-2 text-[23px] font-bold tracking-[-0.025em]">
          {Icon && (
            <span className="grid size-[34px] place-items-center rounded-[9px] bg-brand-soft text-brand-hover">
              <Icon size={19} />
            </span>
          )}
          {title}
        </h1>
        {sub && <p className="mt-[3px] text-[13.5px] text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2.5 max-[900px]:hidden">{actions}</div>}
    </div>
  );
}
