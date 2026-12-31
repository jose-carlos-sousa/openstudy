import { useEffect, useState } from "react";
import type { Model } from "../../worker/api.ts";
import { PROVIDERS, type ProviderId } from "../../worker/providers.ts";
import { db } from "./db.ts";
import { type Choice, settings, useSettings } from "./settings.ts";

export type Choosable = Model & { via: Choice["via"] };
const DAY = 86_400_000;

/** The public model list from models.dev, kept for a day. */
async function catalog(): Promise<Model[]> {
  const hit = (await (await db).get("cache", "models")) as { at: number; list: Model[] } | undefined;
  if (hit && Date.now() - hit.at < DAY) return hit.list;
  try {
    const all = await (await fetch("https://models.dev/api.json", { credentials: "omit" })).json();
    const list = Object.entries(PROVIDERS).flatMap(([provider, p]) => readCatalog(provider, p.name, all[provider]));
    if (!list.length) throw new Error("empty");
    await (await db).put("cache", { at: Date.now(), list }, "models");
    return list;
  } catch { return hit?.list ?? []; }
}
export function readCatalog(provider: string, providerName: string, raw: any): Model[] {
  return Object.values<any>(raw?.models ?? {})
    .filter((m) => m.status !== "deprecated" && m.modalities?.output?.includes("text") && m.modalities?.input?.includes("text") && !m.modalities.output.includes("image") && !/embed|whisper|tts|guard|moderation/i.test(m.id))
    .map((m) => ({
      id: m.id, provider, providerName, name: m.name ?? m.id, images: m.modalities.input.includes("image"), context: m.limit?.context ?? 128000,
      price: [m.cost?.input ?? 0, m.cost?.output ?? 0], effort: !!m.reasoning_options?.some((o: any) => o.values?.includes("low")),
    }));
}
let localList: Promise<Model[]> | undefined;
/** Models from the OpenCode login on this computer. Only exists when running with `npm run dev`. */
function local(): Promise<Model[]> {
  if (!import.meta.env.DEV) return Promise.resolve([]);
  return (localList ??= fetch("/local/models").then(async (r) => (r.ok ? r.json() : [])).catch(() => []));
}
export async function usable(keys = settings().keys): Promise<Choosable[]> {
  const [mine, all] = await Promise.all([local(), Object.values(keys).some(Boolean) ? catalog() : []]);
  return [...mine.map((m) => ({ ...m, via: "local" as const })), ...all.filter((m) => keys[m.provider]).map((m) => ({ ...m, via: "key" as const }))];
}
export const same = (a?: Choice, b?: Choice) => !!a && !!b && a.via === b.via && a.provider === b.provider && a.id === b.id;

// Good value first: fast, cheap and able to read slide images.
const FIRST = ["deepseek-v4.1-flash", "gemini-3.8-flash", "claude-haiku-5-5", "gpt-6-luna", "glm-5.3-flash", "qwen3.8-flash"];
export function pick(list: Choosable[], want?: Choice): Choosable | undefined {
  return list.find((m) => same(m, want)) ?? FIRST.map((id) => list.find((m) => m.id === id || m.id.endsWith("/" + id))).find(Boolean) ?? list.find((m) => m.images) ?? list[0];
}
export const currentModel = async () => pick(await usable(), settings().model);
export function useModels() {
  const s = useSettings(), [list, set] = useState<Choosable[]>(), keys = JSON.stringify(s.keys);
  useEffect(() => { let on = true; void usable(JSON.parse(keys)).then((l) => on && set(l)); return () => { on = false; }; }, [keys]);
  return { list, model: list && pick(list, s.model) };
}
export const providerIds = Object.keys(PROVIDERS) as ProviderId[];
