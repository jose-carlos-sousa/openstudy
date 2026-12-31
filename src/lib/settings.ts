import { useSyncExternalStore } from "react";

export interface Choice { provider: string; id: string }
export interface Settings { lang: "en" | "pt"; /** language of notes, questions and exams */ material: "slides" | "en" | "pt"; theme: "system" | "light" | "dark"; size: "small" | "medium" | "large" | "huge"; model?: Choice }
const KEY = "openstudy-settings", subs = new Set<() => void>();
let state: Settings = { lang: "en", material: "slides", theme: "system", size: "medium" };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { /* storage is blocked */ }

export const settings = () => state;
export function saveSettings(p: Partial<Settings>) {
  state = { ...state, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is blocked */ }
  applyTheme(); subs.forEach((f) => f());
}
export const useSettings = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), settings);

const dark = matchMedia("(prefers-color-scheme: dark)");
export function applyTheme() { document.documentElement.lang = state.lang === "pt" ? "pt-PT" : "en"; document.documentElement.dataset.size = state.size; document.documentElement.dataset.mode = state.theme === "dark" || (state.theme === "system" && dark.matches) ? "dark" : "light"; }
dark.addEventListener("change", applyTheme);
