"use client";

import { useActionState, useMemo, useRef, useState, type RefObject } from "react";

import { deleteDocumentAction } from "@/app/(app)/documents/actions";
import { DocumentUploadForm } from "@/components/documents/document-upload-form";
import { I } from "@/components/hub/icons";
import { Modal } from "@/components/hub/overlays/modal";
import { useOverlays } from "@/components/hub/overlays/overlay-provider";
import { Btn, Card, PageHead, Pill } from "@/components/hub/primitives";
import { Row, Table, Td, Th, useSort } from "@/components/hub/table";
import { cn } from "@/lib/utils";
import type { Tone } from "@/components/hub/tone";
import type { DocumentListItem } from "@/lib/queries/documents-list";
import { isCommissionVoucher } from "@/lib/commissions/voucher";

const VIS_TONE: Record<string, Tone> = {
  "Client Visible": "green",
  "Staff Only": "blue",
  "Internal Only": "slate",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function DeleteDocumentForm({ id, inFlightRef }: { id: string; inFlightRef: RefObject<boolean> }) {
  const { confirm } = useOverlays();
  const confirmedSubmissionRef = useRef(false);
  const [, action, pending] = useActionState<void, FormData>(
    async (_previous, formData) => {
      try {
        await deleteDocumentAction(formData);
      } finally {
        inFlightRef.current = false;
      }
    },
    undefined,
  );

  return (
    <form
      action={action}
      onSubmit={async (e) => {
        if (confirmedSubmissionRef.current) {
          confirmedSubmissionRef.current = false;
          return;
        }
        e.preventDefault();
        if (pending || inFlightRef.current) return;
        const form = e.currentTarget;
        inFlightRef.current = true;
        let submitted = false;
        try {
          const confirmed = await confirm({
            kind: "danger",
            title: "Delete document?",
            message: "Delete this document?",
            confirmLabel: "Delete",
            cancelLabel: "Cancel",
          });
          if (!confirmed || !form.isConnected) return;
          // Each row consumes only its own approval through React's form action.
          confirmedSubmissionRef.current = true;
          form.requestSubmit();
          submitted = !confirmedSubmissionRef.current;
        } finally {
          confirmedSubmissionRef.current = false;
          if (!submitted) inFlightRef.current = false;
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md px-2 py-1 text-[12px] font-semibold text-subtle hover:bg-hover hover:text-red disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
    </form>
  );
}

export function DocumentsList({ items, total }: { items: DocumentListItem[]; total: number }) {
  const [q, setQ] = useState("");
  // A second row must not replace the shared dialog while another delete is in flight.
  const deleteInFlightRef = useRef(false);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return items;
    return items.filter((d) =>
      [d.name, d.documentType, d.clientName, d.referenceNo]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(ql)),
    );
  }, [q, items]);

  const { sorted, sort, toggle } = useSort(filtered, "createdAt", "desc");

  // Upload lives in a modal from the header button; visibility chips narrow the list.
  const { toast } = useOverlays();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [visibility, setVisibility] = useState("All");
  const visibleRows = visibility === "All" ? sorted : sorted.filter((d) => d.visibility === visibility);
  const VISIBILITIES = ["Internal Only", "Staff Only", "Client Visible"];
  const visCount = (v: string) => items.filter((d) => d.visibility === v).length;
  const uploadButton = (
    <Btn variant="primary" onClick={() => setUploadOpen(true)}>
      <I.upload size={15} /> Upload document
    </Btn>
  );
  const uploadModal = uploadOpen && (
    <Modal maxWidth={520} onClose={() => setUploadOpen(false)} footer={<Btn onClick={() => setUploadOpen(false)}>Cancel</Btn>}>
      <h3 className="text-[16px] font-bold">Upload a document</h3>
      <p className="mb-4 mt-1 text-[12.5px] text-muted-foreground">
        Choose a file, then set its type, client and visibility under <b className="font-semibold">Details</b>. Any document up to 25 MB.
      </p>
      <DocumentUploadForm
        onUploaded={() => {
          setUploadOpen(false);
          toast("Document uploaded", "It’s at the top of the list.");
        }}
      />
    </Modal>
  );
  const search = (
    <div className="flex h-9 min-w-[200px] flex-1 items-center gap-2.5 rounded-md border border-border-strong bg-surface px-3 text-muted-foreground focus-within:border-brand sm:max-w-[320px]">
      <I.search size={16} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search documents…" aria-label="Search documents" className="w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-subtle" />
    </div>
  );
  const visChips = (
    <div role="group" aria-label="Visibility" className="flex flex-wrap gap-1.5">
      {["All", ...VISIBILITIES].map((v) => (
        <button key={v} type="button" aria-pressed={visibility === v} onClick={() => setVisibility(v)} className={cn("inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25", visibility === v ? "border-brand bg-brand-soft text-brand-hover" : "border-border-strong bg-card text-muted-foreground hover:text-foreground")}>
          {v}
          <span className="text-[11px] tabular-nums opacity-70">{v === "All" ? items.length : visCount(v)}</span>
        </button>
      ))}
    </div>
  );
  const tableOf = (rows: typeof sorted) => (
    <Table stickyNameColumn={1} className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <thead>
        <tr>
          <Th label="Document" k="name" sort={sort} toggle={toggle} />
          <Th label="Type" k="documentType" sort={sort} toggle={toggle} />
          <Th label="Client" k="clientName" sort={sort} toggle={toggle} />
          <Th label="Visibility" k="visibility" sort={sort} toggle={toggle} />
          <Th label="Status" k="status" sort={sort} toggle={toggle} />
          <Th label="Uploaded" k="createdAt" sort={sort} toggle={toggle} />
          <th className="sticky top-0 border-b border-border-soft bg-surface px-[18px] py-[9px]" />
        </tr>
      </thead>
      <tbody>
        {rows.map((d) => (
          <Row key={d.id} className="cursor-default hover:bg-transparent">
            <Td>
              <div className="flex items-center gap-2.5">
                <span className="grid size-[30px] shrink-0 place-items-center rounded-[9px] bg-surface-3 text-muted-foreground">
                  <I.doc2 size={15} />
                </span>
                <span className="text-[12.5px] font-semibold">{d.name}</span>
              </div>
            </Td>
            <Td className="text-muted-foreground">{d.documentType ?? "—"}</Td>
            <Td className="text-muted-foreground">{d.clientName ?? "—"}</Td>
            <Td><Pill tone={VIS_TONE[d.visibility] ?? "slate"}>{d.visibility}</Pill></Td>
            <Td className="text-muted-foreground">{d.status}</Td>
            <Td className="text-muted-foreground">{fmtDate(d.createdAt)}</Td>
            <Td className="text-right">
              <div className="flex items-center justify-end gap-1.5">
                <a href={`/api/documents/${d.id}/download`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold text-brand-hover hover:bg-hover hover:text-brand">
                  <I.download size={13} /> Download
                </a>
                {!isCommissionVoucher(d) && <DeleteDocumentForm id={d.id} inFlightRef={deleteInFlightRef} />}
              </div>
            </Td>
          </Row>
        ))}
        {rows.length === 0 && (
          <tr>
            <Td colSpan={7} className="py-12 text-center text-muted-foreground">
              {items.length === 0 ? (
                <>No documents yet. <button type="button" onClick={() => setUploadOpen(true)} className="font-semibold text-brand-hover hover:text-brand">Upload the first one.</button></>
              ) : "No documents match."}
            </Td>
          </tr>
        )}
      </tbody>
    </Table>
  );
  const head = (
    <PageHead iconName="folder" title="Documents" sub={`${total} document${total === 1 ? "" : "s"} in the repository`} actions={uploadButton} />
  );

  return (
    <div className="viewport-page flex h-full min-h-0 flex-col overflow-y-auto">
      {head}
      <Card className="flex min-h-[280px] flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border-soft px-4 py-[13px]">
          {search}
          {visChips}
          <span className="ml-auto whitespace-nowrap text-[12.5px] font-semibold text-subtle">{visibleRows.length} of {total}</span>
        </div>
        {tableOf(visibleRows)}
      </Card>
      {uploadModal}
    </div>
  );
}
