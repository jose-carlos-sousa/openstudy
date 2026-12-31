import { globSync, readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
vi.stubGlobal("document", { documentElement: { dataset: {} } });
const { PT } = await import("../src/lib/pt.ts");
const { num, plural, tx, txServer, writeIn } = await import("../src/lib/i18n.ts");
const { saveSettings } = await import("../src/lib/settings.ts");
const holes = (s: string) => [...new Set(s.match(/\{\w+\}/g))].sort();

test("every text has a Portuguese version with the same values in it", () => {
  const used = globSync("src/**/*.{ts,tsx}").flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\btx\([^"()]*?("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string));
  expect(used.length).toBeGreaterThan(250);
  expect(used.filter((k) => !PT[k])).toEqual([]);
  expect(Object.entries(PT).filter(([en, pt]) => holes(en).join() !== holes(pt).join()).map((x) => x[0])).toEqual([]);
});
test("switches language, numbers and server messages", () => {
  expect([tx("Hand in"), plural(1, "card"), plural(2, "question"), num(0.5)]).toEqual(["Hand in", "1 card", "2 questions", "0.5"]);
  expect(writeIn()).toContain("language of the slides");
  saveSettings({ lang: "pt", material: "pt" });
  expect([tx("Hand in"), plural(1, "card"), plural(2, "question"), num(0.5)]).toEqual(["Entregar", "1 cartão", "2 perguntas", "0,5"]);
  expect(txServer("OpenCode's free models have reached their usage limit. Pick a model from another provider. It should work again in about 68 minutes.")).toBe("Os modelos gratuitos do OpenCode atingiram o limite de uso. Escolhe um modelo de outro fornecedor. Deve voltar a funcionar daqui a cerca de 68 minutos.");
  expect(txServer("Quota exceeded for plan. Could not reach OpenCode.")).toBe("Quota exceeded for plan. Não foi possível contactar o OpenCode.");
  expect(writeIn()).toContain("European Portuguese");
});
