"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { I } from "@/components/hub/icons";
import { Card, GlanceBand, StatusBadge } from "@/components/hub/primitives";
import { ClientsHeader } from "@/components/hub/screens/group-accounts-list";
import { ClientCell, Row, Table, Td, Th, useSort } from "@/components/hub/table";
import type { Client } from "@/lib/repositories/clients";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function ClientsList({
  clients,
  total,
  archivedClients = [],
  groupsByClient = {},
  policyProductsByClient = {},
}: {
  /** Active clients only. */
  clients: Client[];
  total: number;
  /** Archived clients, revealed by the "Show archived" toggle. */
  archivedClients?: Client[];
  /** Group-account membership per client id. */
  groupsByClient?: Record<string, { id: string; name: string }>;
  /** Distinct policy product names per client id (no entry = no policies). */
  policyProductsByClient?: Record<string, string[]>;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const visible = useMemo(() => {
    const shown = showArchived ? [...clients, ...archivedClients] : clients;
    return shown.map((c) => ({ ...c, policyProducts: (policyProductsByClient[c.id] ?? []).join(", ") }));
  }, [showArchived, clients, archivedClients, policyProductsByClient]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return visible;
    return visible.filter((c) =>
      [c.fullName, c.email, c.mobileNumber, c.referenceNo, c.leadSource, c.policyProducts]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(ql)),
    );
  }, [q, visible]);

  const { sorted, sort, toggle } = useSort(filtered, "createdAt", "desc");

  const vip = clients.filter((c) => c.vipStatus).length;
  const prospects = clients.filter((c) => c.clientType === "Prospect").length;

  return (
    // Viewport work surface (DESIGN.md): header, figures and search stay put; only the rows scroll.
    <div className="viewport-page flex h-full min-h-0 flex-col overflow-y-auto">
      <ClientsHeader
        view="individuals"
        sub={`${total} client${total === 1 ? "" : "s"} in the system`}
        action={
          <Link
            href="/clients/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-transparent bg-brand px-3.5 text-[13px] font-semibold text-on-brand transition-colors hover:bg-brand-hover"
          >
            <I.plus size={15} /> Add client
          </Link>
        }
      />

      <Card className="flex min-h-[280px] flex-1 flex-col overflow-hidden">
        <GlanceBand
          stats={[
            { val: total, label: "Total clients" },
            { val: prospects, label: "Prospects" },
            { val: vip, label: "VIP" },
          ]}
        />
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border-soft px-4 py-[13px]">
          <div className="flex h-9 min-w-[200px] flex-1 items-center gap-2.5 rounded-md border border-border-strong bg-surface px-3 text-muted-foreground focus-within:border-brand focus-within:ring-[3px] focus-within:ring-brand/20 sm:max-w-[320px]">
            <I.search size={16} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, email, mobile, reference…"
              className="w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-subtle"
            />
          </div>
          {archivedClients.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-muted-foreground">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="size-4 accent-[var(--brand)]"
              />
              Show archived ({archivedClients.length})
            </label>
          )}
          <span className="ml-auto whitespace-nowrap text-[12.5px] font-semibold text-subtle">
            {sorted.length} of {total + (showArchived ? archivedClients.length : 0)}
          </span>
        </div>

        <Table stickyNameColumn={1} className="min-h-0 flex-1 overflow-auto overscroll-contain">
          <thead>
            <tr>
              <Th label="Client" k="fullName" sort={sort} toggle={toggle} />
              <Th label="Reference" k="referenceNo" sort={sort} toggle={toggle} />
              <Th label="Mobile" k="mobileNumber" sort={sort} toggle={toggle} />
              <Th label="Type" k="clientType" sort={sort} toggle={toggle} />
              <Th label="Policy products" k="policyProducts" sort={sort} toggle={toggle} />
              <Th label="Status" k="status" sort={sort} toggle={toggle} />
              <Th label="Added" k="createdAt" sort={sort} toggle={toggle} />
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => (
              <Row
                key={c.id}
                onClick={() => router.push(`/clients/${c.id}`)}
                onMouseEnter={() => router.prefetch(`/clients/${c.id}`)}
              >
                <Td>
                  <div className="flex items-center gap-2">
                    <ClientCell name={c.fullName} sub={c.email ?? undefined} />
                    {c.status === "Archived" && <StatusBadge status="Archived" />}
                    {groupsByClient[c.id] && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/group/${groupsByClient[c.id].id}`);
                        }}
                        title={`Open group account — ${groupsByClient[c.id].name}`}
                        className="inline-flex h-[21px] max-w-[140px] items-center gap-1 truncate rounded-full border border-blue-border bg-blue-soft px-2 text-[11px] font-[650] text-blue transition-opacity hover:opacity-80"
                      >
                        <I.building size={11} className="shrink-0" />
                        <span className="truncate">{groupsByClient[c.id].name}</span>
                      </button>
                    )}
                  </div>
                </Td>
                <Td className="font-mono text-[12px] text-muted-foreground">{c.referenceNo}</Td>
                <Td className="text-muted-foreground">{c.mobileNumber ?? "—"}</Td>
                <Td className="text-muted-foreground">{c.clientType}</Td>
                <Td className="max-w-[260px] whitespace-normal break-words text-muted-foreground">{c.policyProducts || "—"}</Td>
                <Td>
                  <StatusBadge status={c.status} />
                </Td>
                <Td className="text-muted-foreground">{fmtDate(c.createdAt)}</Td>
              </Row>
            ))}
            {sorted.length === 0 && (
              <tr>
                <Td colSpan={7} className="py-12 text-center text-muted-foreground">
                  No clients found.{" "}
                  <Link href="/clients/new" className="font-semibold text-brand-hover hover:text-brand">
                    Add the first one.
                  </Link>
                </Td>
              </tr>
            )}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
