import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/repositories/clients", () => ({ getClientsRepository: () => ({ search: searchClients }) }));
vi.mock("@/lib/repositories/external-contacts", () => ({ getExternalContactsRepository: () => ({ list: listContacts }) }));
const { searchClients, listContacts } = vi.hoisted(() => ({ searchClients: vi.fn(), listContacts: vi.fn() }));

import { getCurrentUser } from "@/lib/auth/current-user";
import type { User } from "@/lib/repositories/users/user.entity";
import { searchEmailRecipientsAction } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue({ id: "staff", role: "Assistant", status: "Active" } as User);
  searchClients.mockResolvedValue([]);
  listContacts.mockResolvedValue([]);
});

describe("searchEmailRecipientsAction", () => {
  it.each([null, { id: "agent", role: "Viewer", status: "Active" }, { id: "inactive", role: "Admin", status: "Inactive" }])("denies unauthorized sessions before contact access: %j", async (actor) => {
    vi.mocked(getCurrentUser).mockResolvedValue(actor as User | null);
    expect(await searchEmailRecipientsAction("ana")).toMatchObject({ ok: false });
    expect(searchClients).not.toHaveBeenCalled();
    expect(listContacts).not.toHaveBeenCalled();
  });

  it("uses the authorized active book and returns only address, label and kind", async () => {
    searchClients.mockResolvedValue([
      { fullName: "Ana Cruz", email: " ANA@example.test ", status: "Active", notes: "private", mobileNumber: "private" },
      { fullName: "Inactive", email: "inactive@example.test", status: "Inactive" },
      { fullName: "Invalid", email: "not mail", status: "Active" },
    ]);
    listContacts.mockResolvedValue([
      { name: "Ana officer", email: "officer@example.test", status: "Active", phone: "private" },
      { name: "Ana duplicate", email: "ana@example.test", status: "Active" },
      { name: "Ana inactive", email: "old@example.test", status: "Inactive" },
      { name: "Unrelated", email: "unrelated@example.test", status: "Active" },
    ]);
    expect(await searchEmailRecipientsAction(" Ana ")).toEqual({ ok: true, data: [
      { email: "ana@example.test", label: "Ana Cruz", kind: "client" },
      { email: "officer@example.test", label: "Ana officer", kind: "external" },
    ] });
    expect(searchClients).toHaveBeenCalledWith("Ana", 8, { includeArchived: false, ownerUserId: null });
    expect(listContacts).toHaveBeenCalledWith({ status: "Active" });
  });

  it("matches external email case-insensitively and caps each source at eight", async () => {
    searchClients.mockResolvedValue(Array.from({ length: 12 }, (_, i) => ({ fullName: `Client ${i}`, email: `client${i}@example.test`, status: "Active" })));
    listContacts.mockResolvedValue(Array.from({ length: 12 }, (_, i) => ({ name: `Officer ${i}`, email: `ana${i}@example.test`, status: "Active" })));
    const result = await searchEmailRecipientsAction("ANA");
    expect(result.ok && result.data.map((option) => option.email)).toEqual([
      ...Array.from({ length: 8 }, (_, i) => `client${i}@example.test`),
      ...Array.from({ length: 8 }, (_, i) => `ana${i}@example.test`),
    ]);
  });

  it("returns no suggestions for an empty term and bounds repository queries", async () => {
    expect(await searchEmailRecipientsAction("  ")).toEqual({ ok: true, data: [] });
    expect(searchClients).not.toHaveBeenCalled();
    await searchEmailRecipientsAction("x".repeat(101));
    expect(searchClients).toHaveBeenCalledWith("x".repeat(100), 8, { includeArchived: false, ownerUserId: null });
  });

  it("reports search failure without leaking repository data", async () => {
    searchClients.mockRejectedValue(new Error("private database text"));
    const result = await searchEmailRecipientsAction("ana");
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).not.toContain("private database text");
  });
});
