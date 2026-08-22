/**
 * Shared types for the in-project assistant engine served at `/api/rag/*`
 * (`src/lib/rag-engine.server.ts`). The event shapes below are the wire
 * contract — keep both sides in sync.
 */

export type RagRole = "user" | "assistant";

export interface RagSource {
  id?: string;
  document_id?: string;
  filename?: string;
  title?: string;
  snippet?: string;
  score?: number;
}

export interface RagMessage {
  role: RagRole;
  content: string;
  sources?: RagSource[];
  created_at?: string;
}

export interface RagConversation {
  id: string;
  title: string;
  updated_at: string;
}

export type RagDocumentStatus = "queued" | "processing" | "indexed" | "failed";

export interface RagDocument {
  id: string;
  filename: string;
  title?: string | null;
  status: RagDocumentStatus;
  uploaded_at: string;
  tags: string[];
  error?: string | null;
}

export interface StreamChatOptions {
  /** Omit to start a new conversation; the service returns the new id. */
  conversationId?: string;
  message: string;
  locale?: string;
  onToken: (token: string) => void;
  signal?: AbortSignal;
}

export interface StreamChatResult {
  conversationId: string;
  sources: RagSource[];
}

export interface UploadDocumentOptions {
  file: File;
  title?: string;
  tags?: string[];
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

/** Single error type the UI renders for every failed call. */
export class RagApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 0) {
    super(message);
    this.name = "RagApiError";
    this.code = code;
    this.status = status;
  }
}

export interface RagClient {
  listConversations(): Promise<RagConversation[]>;
  getConversation(id: string): Promise<RagMessage[]>;
  streamChat(opts: StreamChatOptions): Promise<StreamChatResult>;
  listDocuments(): Promise<RagDocument[]>;
  uploadDocument(opts: UploadDocumentOptions): Promise<RagDocument>;
  deleteDocument(id: string): Promise<void>;
  getDocumentStatus(id: string): Promise<Pick<RagDocument, "id" | "status" | "error">>;
  reindexDocument(id: string): Promise<void>;
}
