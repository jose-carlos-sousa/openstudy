import { tx, txServer } from "../lib/i18n.ts";
import { Banner, Button, Dialog, Meter } from "@cloudflare/kumo";
import { UploadSimpleIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { build, clearJob, useJob } from "../lib/generate.ts";
import { ACCEPTS, accepted, openDoc } from "../lib/pdf.ts";

export const Page = ({ children, wide }: { children: React.ReactNode; wide?: boolean }) => <main className={`mx-auto w-full px-5 pt-10 pb-24 sm:px-8 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>{children}</main>;
export const Title = ({ children }: { children: React.ReactNode }) => <h1 className="text-[1.625rem] leading-tight font-semibold tracking-[-0.015em]">{children}</h1>;

export function Drop({ onFiles, small, disabled }: { onFiles: (f: File[]) => void; small?: boolean; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null), [over, setOver] = useState(false), [bad, setBad] = useState("");
  const take = (l: FileList | null) => { const all = [...(l ?? [])], ok = all.filter(accepted); setBad(ok.length < all.length ? tx("Only PDF, PowerPoint, Word and OpenDocument files work.") : ""); if (ok.length) onFiles(ok); };
  return (
    <div>
      <button type="button" disabled={disabled} onClick={() => ref.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
        className={`flex w-full cursor-pointer items-center justify-center gap-x-2.5 gap-y-1.5 rounded-lg border border-dashed px-6 text-center ${small ? "py-3" : "flex-col py-12"} transition-colors focus-visible:outline-2 focus-visible:outline-kumo-brand ${over ? "border-kumo-brand bg-kumo-tint" : "border-kumo-contrast/25 bg-kumo-base hover:bg-kumo-tint"}`}>
        <UploadSimpleIcon size={small ? 17 : 22} className="text-kumo-subtle" />
        <span className="font-medium">{small ? tx("Add more slides") : tx("Drop your slides here, or choose files")}</span>
        {!small && <span className="text-sm text-kumo-subtle">{tx("PDF or PowerPoint, as many as you like")}</span>}
      </button>
      <input ref={ref} type="file" accept={ACCEPTS} multiple hidden onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
      {bad && <p role="alert" className="mt-2 text-sm text-kumo-danger">{bad}</p>}
    </div>
  );
}

/** Draws one slide at the size of its box, only once it is near the screen. */
export function Thumb({ doc, page, ratio, className = "" }: { doc: string; page: number; ratio: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; let task: { cancel(): void; promise: Promise<void> } | undefined, off = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      try {
        const p = await (await openDoc(doc)).getPage(page); if (off) return;
        const v = p.getViewport({ scale: (Math.max(c.clientWidth, 80) * Math.min(devicePixelRatio, 2)) / p.getViewport({ scale: 1 }).width });
        c.width = v.width; c.height = v.height; task = p.render({ canvas: c, viewport: v, background: "#fff" }); await task.promise;
      } catch { /* cancelled, or the file is gone */ }
    }, { rootMargin: "300px" });
    io.observe(c);
    return () => { off = true; io.disconnect(); task?.cancel(); };
  }, [doc, page]);
  return <canvas ref={ref} aria-hidden className={"block w-full bg-white " + className} style={{ aspectRatio: 1 / ratio }} />;
}

export function JobStatus({ course, onSettings }: { course: string; onSettings: () => void }) {
  const j = useJob(course);
  if (!j) return null;
  if (j.error) return <Banner variant="error" title={txServer(j.error)} description={tx("Everything finished so far is saved.")} action={<span className="flex gap-2">{j.code === "key" ? <Button size="sm" onClick={() => { clearJob(course); onSettings(); }}>{tx("Open settings")}</Button> : <Button size="sm" onClick={() => { clearJob(course); void build(course); }}>{tx("Continue")}</Button>}<Button size="sm" variant="ghost" onClick={() => clearJob(course)}>{tx("Dismiss")}</Button></span>} />;
  return (
    <div className="flex items-end gap-4" role="status">
      <div className="flex-1"><Meter label={tx(j.label)} value={j.done} max={j.total} customValue={j.total > 1 ? tx("{a} of {b}", { a: j.done, b: j.total }) : " "} /><p className="mt-1.5 text-sm text-kumo-subtle">{tx("Keep this tab open. You can use the rest of the app meanwhile.")}</p></div>
      <Button size="sm" variant="secondary" onClick={j.stop}>{tx("Stop")}</Button>
    </div>
  );
}

export function Confirm({ title, text, action, onYes, onClose }: { title: string; text: string; action: string; onYes: () => void; onClose: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()} role="alertdialog">
      <Dialog size="sm" className="p-6"><Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title><Dialog.Description className="mt-2 text-kumo-subtle">{text}</Dialog.Description>
        <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>{tx("Cancel")}</Button><Button variant="destructive" onClick={() => { onYes(); onClose(); }}>{action}</Button></div></Dialog>
    </Dialog.Root>
  );
}

/** A handle on the edge of a panel. Drag it, use the arrow keys, or double-click to reset. */
export function Grip({ side, label, width, set, min, max, normal }: { side: "left" | "right"; label: string; width: number; set: (n: number) => void; min: number; max: () => number; normal: number }) {
  const dir = side === "right" ? 1 : -1, fit = (n: number) => set(Math.round(Math.max(min, Math.min(Math.max(min, max()), n))));
  return <div className="grip" style={{ [side]: -6 }} role="separator" tabIndex={0} aria-orientation="vertical" aria-label={tx("Resize {name}", { name: label })} aria-valuenow={width} title={tx("Drag to resize, double-click to reset")} onDoubleClick={() => set(normal)}
    onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); fit(width + d * dir * 24); } }}
    onPointerDown={(e) => { e.preventDefault(); const el = e.currentTarget, x = e.clientX; el.setPointerCapture(e.pointerId); el.onpointermove = (m) => fit(width + dir * (m.clientX - x)); el.onlostpointercapture = () => { el.onpointermove = null; }; }} />;
}
export function useStored<T>(key: string, init: T) {
  const [v, set] = useState<T>(() => { try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? init; } catch { return init; } });
  return [v, (n: T) => { set(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* storage is blocked */ } }] as const;
}

/** Tab indents and Shift+Tab goes back, as in a code editor. Press Escape first to leave the box with Tab. */
export function indentKeys(e: React.KeyboardEvent<HTMLTextAreaElement>) {
  const box = e.currentTarget;
  if (e.key === "Escape") { box.dataset.leave = "1"; return; }
  const leave = box.dataset.leave; if (e.key !== "Shift") delete box.dataset.leave;
  if (e.key !== "Tab" || leave || box.readOnly || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
  e.preventDefault();
  const { value, selectionStart: a, selectionEnd: b } = box, from = value.lastIndexOf("\n", a - 1) + 1, lines = value.slice(from, b).split("\n");
  // insertText keeps the browser's own undo working.
  const type = (s: string) => document.execCommand(s ? "insertText" : "delete", false, s);
  if (!e.shiftKey && lines.length === 1) { type("    "); return; }
  const next = lines.map((l) => (e.shiftKey ? l.replace(/^(\t| {1,4})/, "") : l && "    " + l)), text = next.join("\n");
  if (text === lines.join("\n")) return;
  box.setSelectionRange(from, b); type(text);
  if (lines.length > 1) box.setSelectionRange(from, from + text.length);
  else { const cut = lines[0].length - text.length; box.setSelectionRange(Math.max(from, a - cut), Math.max(from, b - cut)); }
}
