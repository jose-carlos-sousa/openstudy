import { useEffect, useSyncExternalStore } from "react";
import { settings } from "./settings.ts";

/** What the student is looking at. Pages register it; the AI panel reads it when a message is sent. */
export interface Screen { name: string; prompts: string[]; read: () => { page: string; live?: string; image?: () => Promise<string>; stamp?: string } }
let now: Screen | null = null, picked = "";
const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
export const screen = () => now, selection = () => picked;
export function useScreenInfo() { const f = (cb: () => void) => (subs.add(cb), () => { subs.delete(cb); }); return { screen: useSyncExternalStore(f, screen), picked: useSyncExternalStore(f, selection) }; }
/** Pass null while a nested page registers its own. */
export function useScreen(s: Screen | null, deps: unknown[]) { useEffect(() => { if (!s) return; now = s; picked = ""; tell(); return () => { if (now === s) { now = null; tell(); } }; }, [...deps, settings().lang]); }
/** Text in view, for long pages. */
export const inView = () => [...document.querySelectorAll("main :is(h1,h2,h3,p,li,pre,tr)")].filter((e) => { const b = e.getBoundingClientRect(); return !e.parentElement!.closest("li,tr") && b.height && b.bottom > 60 && b.top < innerHeight; }).map((e) => (e as HTMLElement).innerText.trim()).join("\n").slice(0, 4000);
document.addEventListener("selectionchange", () => {
  const s = getSelection(), n = s?.anchorNode, e = n instanceof Element ? n : n?.parentElement;
  if (!e?.closest("main") || e.closest("input,textarea,.stick")) return; // clicking into the chat keeps the selection
  const t = s!.toString().trim(); if (t !== picked) { picked = t; tell(); }
});
