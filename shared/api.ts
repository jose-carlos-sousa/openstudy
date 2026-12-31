/** Shapes shared by the server and the browser. */
export interface Model {
  id: string;
  provider: string;
  providerName: string;
  name: string;
  images: boolean;
  context: number;
  /** US dollars per million tokens */
  price: [input: number, output: number];
  /** Accepts "low" reasoning effort, which is faster and enough for studying. */
  effort: boolean;
  /** Free, but stops working for a while once a small limit is reached. */
  limited?: boolean;
}
export type Part = { type: "text"; text: string } | { type: "image"; url: string };
export interface Message { role: "system" | "user" | "assistant"; content: string | Part[] }
export interface ChatRequest { provider: string; model: string; effort: boolean; session: string; messages: Message[] }
/** One JSON object per line. */
export type Chunk = { text: string } | { thinking: true } | { error: string } | { done: true };

export function checkRequest(x: unknown): ChatRequest | null {
  const r = x as ChatRequest;
  const ok = r && typeof r.provider === "string" && /^[\w.-]{1,60}$/.test(r.provider) && typeof r.model === "string" && typeof r.effort === "boolean" && /^[\w.:/@~+-]{1,160}$/.test(r.model)
    && typeof r.session === "string" && /^[\w-]{8,64}$/.test(r.session) && Array.isArray(r.messages) && r.messages.length > 0
    && r.messages.every((m) => ["system", "user", "assistant"].includes(m?.role) && (typeof m.content === "string"
      || (Array.isArray(m.content) && m.content.every((p) => (p?.type === "text" && typeof p.text === "string")
        || (p?.type === "image" && typeof p.url === "string" && p.url.startsWith("data:image/jpeg;base64,"))))));
  return ok ? r : null;
}
