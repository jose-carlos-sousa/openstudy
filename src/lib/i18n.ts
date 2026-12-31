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

/** The rule given to the model about which language to write in. */
export const writeIn = () => ({
  slides: "Write in the main language of the slides. If that is Portuguese, use European Portuguese unless the slides are clearly Brazilian.",
  en: "Write everything in English, even when the slides are in another language.",
  pt: "Write everything in European Portuguese (pt-PT, not Brazilian), even when the slides are in another language.",
})[settings().material] + " Keep code, names and technical terms that are normally not translated.";
