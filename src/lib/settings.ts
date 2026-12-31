import { useSyncExternalStore } from "react";

export interface Choice { via: "local" | "key"; provider: string; id: string }
export interface Settings { theme: "system" | "light" | "dark"; model?: Choice; keys: Record<string, string> }
const KEY = "openstudy-settings", subs = new Set<() => void>();
let state: Settings = { theme: "system", keys: {} };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { /* storage is blocked */ }

export const settings = () => state;
export function saveSettings(p: Partial<Settings>) {
  state = { ...state, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is blocked */ }
  applyTheme(); subs.forEach((f) => f());
}
export const useSettings = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), settings);

const dark = matchMedia("(prefers-color-scheme: dark)");
export function applyTheme() { document.documentElement.dataset.mode = state.theme === "dark" || (state.theme === "system" && dark.matches) ? "dark" : "light"; }
dark.addEventListener("change", applyTheme);
