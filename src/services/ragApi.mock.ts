/**
 * Dev/mock implementation of the RAG client. Enabled with VITE_RAG_MOCK=true or
 * whenever VITE_RAG_API_URL is not configured, so both new screens are fully
 * clickable before the Python service exists.
 */
import {
  RagApiError,
  type RagClient,
  type RagConversation,
  type RagDocument,
  type RagMessage,
  type RagSource,
  type StreamChatOptions,
  type StreamChatResult,
  type UploadDocumentOptions,
} from "./ragApi.types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 10);

const MOCK_SOURCES: RagSource[] = [
  {
    id: "s1",
    document_id: "doc-1",
    filename: "piu-academic-regulations.pdf",
    title: "Academic Regulations 2026",
    snippet:
      "Students must register for a minimum of 12 credit hours per semester unless granted an exception by the academic advisor.",
    score: 0.91,
  },
  {
    id: "s2",
    document_id: "doc-2",
    filename: "admissions-guide.docx",
    title: "Admissions Guide",
    snippet:
      "Applications for the fall intake close on 15 August. Scholarship applicants must submit transcripts and a motivation letter.",
    score: 0.78,
  },
];

const conversations: RagConversation[] = [
  {
    id: "conv-demo",
    title: "Admission requirements",
    updated_at: new Date(Date.now() - 3600_000).toISOString(),
  },
];

const history = new Map<string, RagMessage[]>([
  [
    "conv-demo",
    [
      {
        role: "user",
        content: "What are the admission requirements?",
        created_at: new Date(Date.now() - 3700_000).toISOString(),
      },
      {
        role: "assistant",
        content:
          "You need a **secondary school certificate**, a valid ID document, and a completed application form.\n\n- Applications close on 15 August for the fall intake\n- Scholarship applicants also submit transcripts",
        sources: MOCK_SOURCES,
        created_at: new Date(Date.now() - 3600_000).toISOString(),
      },
    ],
  ],
]);

const documents: RagDocument[] = [
  {
    id: "doc-1",
    filename: "piu-academic-regulations.pdf",
    title: "Academic Regulations 2026",
    status: "indexed",
    uploaded_at: new Date(Date.now() - 86_400_000).toISOString(),
    tags: ["regulations", "academic"],
  },
  {
    id: "doc-2",
    filename: "admissions-guide.docx",
    title: "Admissions Guide",
    status: "processing",
    uploaded_at: new Date(Date.now() - 600_000).toISOString(),
    tags: ["admissions"],
  },
  {
    id: "doc-3",
    filename: "scanned-brochure.png",
    title: null,
    status: "failed",
    uploaded_at: new Date(Date.now() - 7200_000).toISOString(),
    tags: [],
    error: "No extractable text found in the file.",
  },
];

/** Simulates the asynchronous queued -> processing -> indexed pipeline. */
function advance(id: string) {
  setTimeout(() => {
    const d = documents.find((x) => x.id === id);
    if (d && d.status === "queued") d.status = "processing";
  }, 4000);
  setTimeout(() => {
    const d = documents.find((x) => x.id === id);
    if (d && d.status === "processing") d.status = "indexed";
  }, 12000);
}

const REPLY =
  "Based on the PIU knowledge base, here is what I found:\n\n" +
  "1. **Registration** requires at least 12 credit hours per semester.\n" +
  "2. Exceptions need approval from your academic advisor.\n\n" +
  "```text\nMinimum load: 12 CH\nMaximum load: 18 CH\n```\n\n" +
  "Contact the registrar's office for anything case-specific.";

export const mockRagClient: RagClient = {
  async listConversations() {
    await sleep(250);
    return [...conversations].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  },

  async getConversation(id) {
    await sleep(250);
    const msgs = history.get(id);
    if (!msgs) throw new RagApiError("not_found", "Conversation not found", 404);
    return msgs;
  },

  async streamChat({ conversationId, message, onToken, signal }: StreamChatOptions) {
    const id = conversationId ?? `conv-${uid()}`;
    if (!history.has(id)) {
      history.set(id, []);
      conversations.unshift({
        id,
        title: message.slice(0, 60),
        updated_at: new Date().toISOString(),
      });
    }
    const msgs = history.get(id)!;
    msgs.push({ role: "user", content: message, created_at: new Date().toISOString() });

    await sleep(600);
    let acc = "";
    for (const chunk of REPLY.match(/\s*\S+/g) ?? []) {
      if (signal?.aborted) throw new RagApiError("aborted", "Stream aborted");
      acc += chunk;
      onToken(chunk);
      await sleep(35);
    }
    msgs.push({
      role: "assistant",
      content: acc,
      sources: MOCK_SOURCES,
      created_at: new Date().toISOString(),
    });
    const conv = conversations.find((c) => c.id === id);
    if (conv) conv.updated_at = new Date().toISOString();

    return { conversationId: id, sources: MOCK_SOURCES } satisfies StreamChatResult;
  },

  async listDocuments() {
    await sleep(250);
    return [...documents].sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
  },

  async uploadDocument({ file, title, tags, onProgress }: UploadDocumentOptions) {
    for (let p = 10; p <= 100; p += 15) {
      await sleep(120);
      onProgress?.(Math.min(p, 100));
    }
    const doc: RagDocument = {
      id: `doc-${uid()}`,
      filename: file.name,
      title: title ?? null,
      status: "queued",
      uploaded_at: new Date().toISOString(),
      tags: tags ?? [],
    };
    documents.unshift(doc);
    advance(doc.id);
    return doc;
  },

  async deleteDocument(id) {
    await sleep(200);
    const i = documents.findIndex((d) => d.id === id);
    if (i === -1) throw new RagApiError("not_found", "Document not found", 404);
    documents.splice(i, 1);
  },

  async getDocumentStatus(id) {
    await sleep(120);
    const d = documents.find((x) => x.id === id);
    if (!d) throw new RagApiError("not_found", "Document not found", 404);
    return { id: d.id, status: d.status, error: d.error ?? null };
  },

  async reindexDocument(id) {
    await sleep(250);
    const d = documents.find((x) => x.id === id);
    if (!d) throw new RagApiError("not_found", "Document not found", 404);
    d.status = "queued";
    d.error = null;
    advance(id);
  },
};
