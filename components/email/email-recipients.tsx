"use client";

import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";

import { searchEmailRecipientsAction } from "@/app/(app)/email/actions";
import { Btn, INPUT } from "@/components/hub/primitives";
import type { ActionResult } from "@/lib/actions/context";
import {
  EmailRecipientsError, isValidMailboxAddress, MAX_EMAIL_RECIPIENTS, normalizeEmailRecipients,
  type EmailRecipientOption, type EmailRecipients,
} from "@/lib/communications/email-recipients";
import { cn } from "@/lib/utils";

type SearchRecipients = (query: string) => Promise<ActionResult<EmailRecipientOption[]>>;
type RecipientField = keyof EmailRecipients;

function useSuggestions(query: string, search: SearchRecipients) {
  const term = query.trim().slice(0, 100);
  const [result, setResult] = useState<{ term: string; options: EmailRecipientOption[]; error?: string }>({ term: "", options: [] });
  useEffect(() => {
    if (!term) return;
    let live = true;
    const timer = setTimeout(() => {
      search(term).then((response) => {
        if (live) setResult(response.ok ? { term, options: response.data } : { term, options: [], error: response.error });
      }).catch(() => {
        if (live) setResult({ term, options: [], error: "Suggestions could not be loaded. You can still enter an email address." });
      });
    }, 160);
    return () => { live = false; clearTimeout(timer); };
  }, [term, search]);
  return term && result.term === term ? result : { term, options: [] };
}

function RecipientLine({ field, value, requiredTo, text, setText, error, commit, remove, disabled, search }: {
  field: RecipientField;
  value: EmailRecipients;
  requiredTo: string[];
  text: string;
  setText(text: string): void;
  error?: string;
  commit(text: string): boolean;
  remove(address: string): void;
  disabled?: boolean;
  search: SearchRecipients;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const removeRefs = useRef(new Map<string, HTMLButtonElement>());
  const suggestions = useSuggestions(text, search);
  const options = suggestions.options.filter((option) => !value.toRecipients.includes(option.email) && !value.ccRecipients.includes(option.email));
  const open = focused && options.length > 0 && !disabled;
  const selected = Math.min(active, Math.max(0, options.length - 1));
  const label = field === "toRecipients" ? "To" : "CC";
  const choose = (option: EmailRecipientOption) => {
    if (commit(option.email)) { setText(""); setActive(-1); }
    inputRef.current?.focus();
  };
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="text-[12px] font-semibold text-muted-foreground">{label}{field === "toRecipients" && <span aria-hidden="true"> *</span>}</label>
      <div className="relative min-w-0">
        <div className={cn(INPUT, "flex h-auto min-h-10 min-w-0 flex-wrap items-center gap-1.5 py-1 focus-within:border-brand", disabled && "opacity-60", error && "border-red-border")}>
          {value[field].map((address) => {
            const required = field === "toRecipients" && requiredTo.includes(address.toLowerCase());
            return (
              <span key={address} className="inline-flex max-w-full items-center gap-1 rounded-md border border-border-soft bg-surface-2 px-2 py-1 text-[12px]">
                <span className="min-w-0 break-all">{address}</span>
                {required ? <span className="shrink-0 text-[11px] font-semibold text-subtle">Required</span> : (
                  <button type="button" ref={(node) => { if (node) removeRefs.current.set(address, node); else removeRefs.current.delete(address); }}
                    aria-label={`Remove ${address} from ${label}`} disabled={disabled}
                    className="shrink-0 rounded-sm p-0.5 text-subtle hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed"
                    onClick={() => { remove(address); inputRef.current?.focus(); }}>
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </span>
            );
          })}
          <input ref={inputRef} id={id} type="text" inputMode="email" autoComplete="off" spellCheck={false}
            role="combobox" aria-label={`${label} recipients`} aria-autocomplete="list" aria-expanded={open}
            aria-controls={open ? `${id}-options` : undefined} aria-activedescendant={open && selected >= 0 ? `${id}-option-${selected}` : undefined}
            aria-invalid={!!error} aria-describedby={error ? `${id}-error` : suggestions.error ? `${id}-search-error` : undefined}
            value={text} disabled={disabled} placeholder="Add email address"
            className="min-w-24 flex-1 bg-transparent py-1 text-[13px] text-foreground outline-none placeholder:text-subtle"
            onChange={(event) => { setText(event.target.value); setActive(-1); setFocused(true); }}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); if (text.trim()) commit(text); }}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData("text");
              if (/[,;\r\n]/.test(pasted)) { event.preventDefault(); const combined = text + pasted; setText(combined); commit(combined); }
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" && options.length) { event.preventDefault(); setFocused(true); setActive((selected + 1) % options.length); }
              else if (event.key === "ArrowUp" && options.length) { event.preventDefault(); setFocused(true); setActive((selected + options.length - 1) % options.length); }
              else if (event.key === "Escape") setFocused(false);
              else if (event.key === "Enter" || event.key === "," || event.key === ";") {
                event.preventDefault();
                if (event.key === "Enter" && open && selected >= 0) choose(options[selected]);
                else if (text.trim()) commit(text);
              } else if (event.key === "Backspace" && !text) {
                const removable = value[field].filter((address) => field !== "toRecipients" || !requiredTo.includes(address.toLowerCase()));
                const last = removable[removable.length - 1];
                if (last) { event.preventDefault(); removeRefs.current.get(last)?.focus(); }
              }
            }} />
        </div>
        {open && (
          <ul id={`${id}-options`} role="listbox" aria-label={`${label} contact suggestions`}
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-52 overflow-y-auto overscroll-contain rounded-md border border-border bg-card py-1 shadow-pop">
            {options.map((option, index) => (
              <li key={option.email} id={`${id}-option-${index}`} role="option" aria-selected={index === selected}
                className={cn("cursor-pointer px-3 py-2 text-[12px]", index === selected ? "bg-hover" : "hover:bg-hover")}
                onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}>
                <span className="block break-words font-semibold">{option.label}</span>
                <span className="block break-all text-muted-foreground">{option.email} · {option.kind === "client" ? "Client" : "External contact"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="text-[12px] text-red">{error}</p>}
      {suggestions.error && <p id={`${id}-search-error`} role="status" className="text-[12px] text-muted-foreground">{suggestions.error} Manual email entry is available.</p>}
    </div>
  );
}

/** Controlled delivery envelope; linked client context is never changed by recipient selection. */
export function EmailRecipientFields({ value, onChange, onValidityChange, requiredTo, disabled, searchRecipients = searchEmailRecipientsAction }: {
  value: EmailRecipients;
  onChange(value: EmailRecipients): void;
  onValidityChange(valid: boolean): void;
  requiredTo: string[];
  disabled?: boolean;
  searchRecipients?: SearchRecipients;
}) {
  const ccId = useId();
  const [ccOpen, setCcOpen] = useState(value.ccRecipients.length > 0);
  const [text, setText] = useState({ toRecipients: "", ccRecipients: "" });
  const [errors, setErrors] = useState<Partial<Record<RecipientField, string>>>({});
  const required = requiredTo.map((address) => address.trim().toLowerCase());
  let envelopeError: EmailRecipientsError | undefined;
  try {
    const normalized = normalizeEmailRecipients(value);
    if (required.some((address) => !normalized.toRecipients.includes(address))) {
      envelopeError = new EmailRecipientsError("Keep the required recipient in To.", "toRecipients");
    }
  } catch (error) { if (error instanceof EmailRecipientsError) envelopeError = error; else throw error; }
  const valid = !envelopeError && !text.toRecipients.trim() && !text.ccRecipients.trim();
  const callbackRef = useRef(onValidityChange);
  useEffect(() => { callbackRef.current = onValidityChange; }, [onValidityChange]);
  const validityKey = JSON.stringify([value.toRecipients, value.ccRecipients, text, required, valid]);
  useEffect(() => { callbackRef.current(valid); }, [valid, validityKey]);
  const showCc = ccOpen || value.ccRecipients.length > 0 || !!errors.ccRecipients || envelopeError?.field === "ccRecipients";
  if (showCc && !ccOpen) setCcOpen(true);

  const commit = (field: RecipientField, input: string): boolean => {
    const tokens = input.split(/[,;\r\n]+/).map((token) => token.trim()).filter(Boolean);
    if (!tokens.length) { setText((current) => ({ ...current, [field]: "" })); return true; }
    if (tokens.some((token) => !isValidMailboxAddress(token))) {
      setErrors((current) => ({ ...current, [field]: "Enter valid email addresses without names or extra text." }));
      return false;
    }
    const toRecipients = [...new Set((field === "toRecipients" ? [...value.toRecipients, ...tokens] : value.toRecipients).map((address) => address.trim().toLowerCase()))];
    const toSet = new Set(toRecipients);
    const ccRecipients = [...new Set((field === "ccRecipients" ? [...value.ccRecipients, ...tokens] : value.ccRecipients).map((address) => address.trim().toLowerCase()))].filter((address) => !toSet.has(address));
    if (toRecipients.length + ccRecipients.length > MAX_EMAIL_RECIPIENTS) {
      setErrors((current) => ({ ...current, [field]: `Use no more than ${MAX_EMAIL_RECIPIENTS} recipients in total.` }));
      return false;
    }
    onChange({ toRecipients, ccRecipients });
    setText((current) => ({ ...current, [field]: "" }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    return true;
  };
  const line = (field: RecipientField) => (
    <RecipientLine field={field} value={value} requiredTo={required} text={text[field]} disabled={disabled} search={searchRecipients}
      setText={(entry) => { setText((current) => ({ ...current, [field]: entry })); setErrors((current) => ({ ...current, [field]: undefined })); }}
      error={errors[field] ?? (envelopeError?.field === field ? envelopeError.message : undefined)}
      commit={(entry) => commit(field, entry)} remove={(address) => onChange({ ...value, [field]: value[field].filter((item) => item !== address) })} />
  );
  return (
    <div className="min-w-0 space-y-3">
      {line("toRecipients")}
      <Btn type="button" size="sm" variant="ghost" disabled={disabled} aria-expanded={showCc} aria-controls={ccId} onClick={() => setCcOpen(true)}>Add CC</Btn>
      <div id={ccId} hidden={!showCc}>{showCc && line("ccRecipients")}</div>
    </div>
  );
}
