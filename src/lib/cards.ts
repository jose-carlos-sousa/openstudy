import type { Flashcard } from "./types.ts";

/** Days until a card returns after being known 1, 2, 3... times in a row. */
const DAYS = [1, 3, 7, 16, 35];
const midnight = (now: number, days: number) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); return d.getTime(); };
export const isDue = (c: Flashcard, now = Date.now()) => c.due === undefined || c.due <= now;
/** Practising a card early does not push it further away; forgetting it always brings it back. */
export function grade(c: Flashcard, knew: boolean, now = Date.now()): Pick<Flashcard, "box" | "due"> {
  if (!knew) return { box: 0, due: now };
  if (!isDue(c, now)) return { box: c.box, due: c.due };
  const box = (c.box ?? 0) + 1;
  return { box, due: midnight(now, DAYS[Math.min(box, DAYS.length) - 1]) };
}
export const daysAway = (due: number, now = Date.now()) => Math.round((midnight(due, 0) - midnight(now, 0)) / 86_400_000);
