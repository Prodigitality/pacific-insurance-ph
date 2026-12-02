import { DocumentsList } from "@/components/documents/documents-list";
import { getAgentScope } from "@/lib/auth/agent-scope";
import { listDocumentsWithClient } from "@/lib/queries/documents-list";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const { items, total } = await listDocumentsWithClient(200, await getAgentScope());
  return <DocumentsList items={items} total={total} />;
}
