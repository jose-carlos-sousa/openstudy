import { NOUNS, PT } from "./pt.ts";
import { settings } from "./settings.ts";

type Vars = Record<string, string | number>;
const pt = () => settings().lang === "pt";
const fill = (s: string, v?: Vars) => (v ? s.replace(/\{(\w+)\}/g, (all, k) => String(v[k] ?? all)) : s);
export const locale = () => (pt() ? "pt-PT" : "en-GB");
/** Translates text in the app. The English text is the key; {name} marks a value. */
export const tx = (en: string, vars?: Vars) => fill((pt() && PT[en]) || en, vars);
/** Translates a message from the server, where numbers are already filled in. Unknown text stays as it is. */
export function txServer(s: string) {
  if (!pt() || PT[s]) return tx(s);
  // Longest run of sentences that is known, from left to right.
  const parts = s.split(/(?<=\.) /), out: string[] = [];
  for (let i = 0; i < parts.length; ) {
    let j = parts.length, hit: string | undefined;
    for (; j > i; j--) { const x = parts.slice(i, j).join(" "), n = x.match(/\d+/)?.[0]; hit = PT[x] ?? (n && PT[x.replace(n, "{n}")]?.replace("{n}", n)); if (hit) break; }
    if (hit) { out.push(hit); i = j; } else out.push(parts[i++]);
  }
  return out.join(" ");
}
export const plural = (n: number, w: string) => (pt() ? `${n} ${NOUNS[w][n === 1 ? 0 : 1]}` : `${n} ${w}${n === 1 ? "" : "s"}`);
export const num = (n: number) => { const s = String(Math.round(n * 100) / 100); return pt() ? s.replace(".", ",") : s; };

/** The language of some slides, if it is clearly English or Portuguese. Common words that Spanish does not share. */
export function languageOf(text: string): "en" | "pt" | null {
  const count = (r: RegExp) => text.match(r)?.length ?? 0;
  const en = count(/\b(the|of|and|is|are|to|with|that|for|which)\b/gi), pt = count(/(?<!\p{L})(não|uma|um|os|com|em|é|são|dos|das|ao|pelo|pela)(?!\p{L})/giu);
  return Math.max(en, pt) < 5 ? null : en > 2 * pt ? "en" : pt > 2 * en ? "pt" : null;
}
/** The rule given to the model about which language to write in. It names only that language: mentioning another makes models drift into it. */
export function writeIn(slides: string) {
  const choice = settings().material, found = choice === "slides" ? languageOf(slides) : choice;
  return (found === "en" ? "Write everything in English."
    : found === "pt" ? `Write everything in European Portuguese (pt-PT${choice === "pt" ? ", not Brazilian)." : "), or in Brazilian Portuguese if the slides clearly are."}`
    : "Write in the main language of the slides.") + " Keep code, names and technical terms that are normally not translated.";
}
