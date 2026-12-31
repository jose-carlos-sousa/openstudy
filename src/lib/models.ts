import { useSyncExternalStore } from "react";
import type { Model } from "../../shared/api.ts";
import { api } from "./db.ts";
import { type Choice, settings, useSettings } from "./settings.ts";

/** Every model from the providers connected in OpenCode. */
let models: { list?: Model[]; error?: string } = {}, loading: Promise<void> | undefined;
const subs = new Set<() => void>();
export function loadModels(again = false) {
  if (loading && !again) return loading;
  if (again) { models = {}; subs.forEach((f) => f()); }
  return (loading = api<Model[]>("models" + (again ? "?again" : "")).then((list) => { models = { list }; }, (e) => { models = { list: [], error: e.message }; loading = undefined; }).then(() => subs.forEach((f) => f())));
}
export const same = (a?: Choice, b?: Choice) => !!a && !!b && a.provider === b.provider && a.id === b.id;
// Good value first: fast, cheap and able to read slide images.
const FIRST = ["gpt-6-luna", "claude-haiku-5-5", "gemini-3.8-flash", "deepseek-v4.1-flash-fast", "qwen3.8-flash", "deepseek-v4.1-flash", "glm-5.3-flash"];
export function pick(list: Model[], want?: Choice): Model | undefined {
  return list.find((m) => same(m, want)) ?? FIRST.map((id) => list.find((m) => m.id === id || m.id.endsWith("/" + id))).find(Boolean) ?? list.find((m) => m.images && !m.limited) ?? list.find((m) => m.images) ?? list[0];
}
export const currentModel = async () => { await loadModels(); return pick(models.list ?? [], settings().model); };
export function useModels() {
  const s = useSettings(), m = useSyncExternalStore((f) => { subs.add(f); void loadModels(); return () => subs.delete(f); }, () => models);
  return { ...m, model: m.list && pick(m.list, s.model) };
}
