import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { db, put, uid } from "./db.ts";
import type { Doc, Mark } from "./types.ts";

pdfjs.GlobalWorkerOptions.workerSrc = worker;
const ASSETS = { cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/", isEvalSupported: false };
const load = async (b: Blob) => pdfjs.getDocument({ data: new Uint8Array(await b.arrayBuffer()), ...ASSETS }).promise;

const open = new Map<string, Promise<pdfjs.PDFDocumentProxy>>();
export function openDoc(id: string) {
  let p = open.get(id);
  if (!p) { p = db.then((d) => d.get("files", id)).then((f) => { if (!f) throw new Error("This file is missing."); return load(f); }); p.catch(() => open.delete(id)); open.set(id, p); }
  return p;
}
export async function readPdf(file: Blob, progress?: (done: number, total: number) => void) {
  let pdf: pdfjs.PDFDocumentProxy;
  try { pdf = await load(file); } catch (e) { throw new Error((e as Error).name === "PasswordException" ? "it is password protected" : "it is not a readable PDF"); }
  const texts: string[] = [], ratios: number[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), c = await p.getTextContent();
    texts.push(c.items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim());
    ratios.push(v.height / v.width); p.cleanup(); progress?.(n, pdf.numPages);
  }
  await pdf.loadingTask.destroy();
  return { texts, ratios };
}
export async function addPdf(courseId: string, file: File, order: number, progress?: (done: number, total: number) => void): Promise<Doc> {
  const r = await readPdf(file, progress), doc: Doc = { id: uid(), courseId, name: file.name.replace(/\.pdf$/i, ""), order, ...r };
  await (await db).put("files", file.slice(0, file.size, "application/pdf"), doc.id);
  await put("docs", doc);
  return doc;
}

export const pathOf = (a: number[]) => {
  if (a.length < 4) return `M${a[0]} ${a[1]}l.1 0`;
  let d = `M${a[0]} ${a[1]}`;
  for (let i = 2; i < a.length - 2; i += 2) d += `Q${a[i]} ${a[i + 1]} ${(a[i] + a[i + 2]) / 2} ${(a[i + 1] + a[i + 3]) / 2}`;
  return d + `L${a[a.length - 2]} ${a[a.length - 1]}`;
};
/** The page as a JPEG data URL, with the student's drawings on it. */
export async function snapshot(docId: string, page: number, marks: Mark[] = [], long = 1300): Promise<string> {
  const p = await (await openDoc(docId)).getPage(page), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: long / Math.max(v1.width, v1.height) });
  const c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
  await p.render({ canvas: c, viewport: v, background: "#fff" }).promise;
  const x = c.getContext("2d")!; x.setTransform(1, 0, 0, 1, 0, 0); x.scale(c.width / 1000, c.width / 1000);
  x.globalCompositeOperation = "multiply"; x.lineCap = x.lineJoin = "round";
  for (const k of ["h", "p"]) for (const m of marks) if (m.k !== "t" && m.k === k) { x.strokeStyle = m.c; x.lineWidth = m.s; x.stroke(new Path2D(pathOf(m.a))); }
  x.globalCompositeOperation = "source-over"; x.textBaseline = "top";
  for (const m of marks) if (m.k === "t") {
    x.font = `${m.s}px sans-serif`;
    const ls = m.v.split("\n").flatMap((p) => { const out: string[] = []; let l = ""; for (const w of p.split(" ")) { const y = l ? l + " " + w : w; if (l && x.measureText(y).width > Math.min(580, 980 - m.x)) { out.push(l); l = w; } else l = y; } return [...out, l]; });
    x.fillStyle = "#fffbe0"; x.fillRect(m.x, m.y, Math.max(...ls.map((l) => x.measureText(l).width)) + m.s * 0.7, ls.length * m.s * 1.3 + m.s * 0.3);
    x.fillStyle = m.c; ls.forEach((l, i) => x.fillText(l, m.x + m.s * 0.35, m.y + m.s * (0.25 + 1.3 * i)));
  }
  return c.toDataURL("image/jpeg", 0.85);
}
export { TextLayer } from "pdfjs-dist";
