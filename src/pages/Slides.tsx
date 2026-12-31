import { tx } from "../lib/i18n.ts";
import { Button, Checkbox, Empty, Input, cn } from "@cloudflare/kumo";
import { ArrowUUpLeftIcon, ArrowUUpRightIcon, CaretLeftIcon, CaretRightIcon, CornersOutIcon, CursorIcon, EraserIcon, HighlighterIcon, MinusIcon, NoteIcon, PenIcon, PlusIcon, SidebarSimpleIcon, TextTIcon, TrashIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { useCourse } from "../App.tsx";
import { Grip, Thumb, useStored } from "../components/ui.tsx";
import { list, put } from "../lib/db.ts";
import { TextLayer, openDoc, pathOf, snapshot } from "../lib/pdf.ts";
import { useScreen } from "../lib/screen.ts";
import type { Mark, PageMarks, Stroke, TextNote } from "../lib/types.ts";

type Tool = "move" | "pen" | "hl" | "text" | "erase";
const INK = [["#d3261c", "Red"], ["#1f4fd1", "Blue"], ["#14803c", "Green"], ["#1b1b1b", "Black"]], LIGHT = [["#ffe23d", "Yellow"], ["#8df09a", "Green"], ["#ffb0d6", "Pink"], ["#9fd8ff", "Blue"]];
const SIZES = { pen: [2.5, 5, 9], hl: [16, 26, 40], text: [17, 23, 32] };
const TOOLS: [Tool, string, string, typeof PenIcon][] = [["move", "Select", "V", CursorIcon], ["pen", "Pen", "P", PenIcon], ["hl", "Highlighter", "H", HighlighterIcon], ["text", "Text", "T", TextTIcon], ["erase", "Eraser", "E", EraserIcon]];
const EMPTY: PageMarks = { items: [], note: "" };
const isNear = (m: Stroke, x: number, y: number) => { const a = m.a, r = 9 + m.s / 2; if (a.length < 4) return Math.hypot(a[0] - x, a[1] - y) < r; for (let i = 0; i < a.length - 2; i += 2) { const dx = a[i + 2] - a[i], dy = a[i + 3] - a[i + 1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[i]) * dx + (y - a[i + 1]) * dy) / l)) : 0; if (Math.hypot(a[i] + t * dx - x, a[i + 1] + t * dy - y) < r) return true; } return false; };

export default function Slides() {
  const { course, docs } = useCourse(), params = useParams<{ doc?: string; page?: string }>(), [, go] = useLocation();
  const pages = useMemo(() => docs.flatMap((d) => d.texts.map((text, i) => ({ doc: d, page: i + 1, text, key: `${d.id}:${i + 1}` }))), [docs]);
  const [last, setLast] = useStored(`openstudy-at-${course.id}`, ""), want = params.doc ? `${params.doc}:${params.page ?? 1}` : last, k = Math.max(0, pages.findIndex((p) => p.key === want)), cur = pages[k];
  const [ui, setUi] = useStored("openstudy-viewer", { list: innerWidth > 1000, listW: 200, notes: false, notesW: 280, tool: "move" as Tool, color: { pen: 0, hl: 0, text: 0 }, size: { pen: 0, hl: 1, text: 1 } });
  const [marks, setMarks] = useState<Record<string, PageMarks>>(), [zoom, setZoom] = useState(1), [find, setFind] = useState(""), [only, setOnly] = useState(false), [failed, setFailed] = useState(false);
  const undo = useRef<Record<string, { back: Mark[][]; next: Mark[][] }>>({}), root = useRef<HTMLDivElement>(null), live = useRef(marks); live.current = marks;
  const tool = ui.tool, kind = tool === "pen" || tool === "hl" || tool === "text" ? tool : null;
  const show = useCallback((n: number) => { const p = pages[Math.max(0, Math.min(pages.length - 1, n))]; if (p) go(`/c/${course.id}/slides/${p.doc.id}/${p.page}`, { replace: true }); }, [pages, course.id]);
  useEffect(() => { if (cur) setLast(cur.key); }, [cur?.key]);
  useEffect(() => { void Promise.all(docs.map((d) => list("marks", d.id))).then((l) => setMarks(Object.fromEntries(l.flat()))); }, [docs.map((d) => d.id).join()]);
  const write = (key: string, v: PageMarks) => { live.current = { ...live.current, [key]: v }; setMarks(live.current); void put("marks", key, v, true).then(() => setFailed(false), () => setFailed(true)); };
  const mine = (marks && cur && marks[cur.key]) || EMPTY, h = cur && undo.current[cur.key];
  const setItems = useCallback((key: string, items: Mark[]) => { const old = live.current?.[key] ?? EMPTY, u = (undo.current[key] ??= { back: [], next: [] }); u.back.push(old.items); u.next = []; write(key, { ...old, items }); }, []);
  const step = (a: "back" | "next") => { const u = undo.current[cur.key], v = u?.[a].pop(); if (!v) return; u[a === "back" ? "next" : "back"].push(mine.items); write(cur.key, { ...mine, items: v }); };
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()), scale = (z: number) => setZoom(Math.max(0.5, Math.min(4, z)));
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.("input,textarea,select,[contenteditable=true],[role=dialog],[role=tab],[role=listbox]")) return;
      const c = e.key.toLowerCase(), z = e.ctrlKey || e.metaKey;
      if (z && (c === "z" || c === "y")) { e.preventDefault(); step(c === "y" || e.shiftKey ? "next" : "back"); return; }
      if (z || e.altKey) return;
      const t = TOOLS.find((t) => t[2].toLowerCase() === c);
      const act = t ? () => setUi({ ...ui, tool: t[0] }) : ({ arrowright: () => show(k + 1), pagedown: () => show(k + 1), arrowleft: () => show(k - 1), pageup: () => show(k - 1), f: full, "+": () => scale(zoom * 1.25), "=": () => scale(zoom * 1.25), "-": () => scale(zoom / 1.25), "0": () => scale(1) } as Record<string, () => void>)[c];
      if (act) { e.preventDefault(); act(); }
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  });
  useScreen({ name: cur ? tx("slide {n}", { n: k + 1 }) : tx("slides"), prompts: [tx("Explain this"), tx("Quiz me on this")], read: () => { const m = live.current?.[cur.key] ?? EMPTY, t = course.topics.find((t) => t.refs.some((r) => r.doc === cur.doc.id && r.page === cur.page)); return { page: `Slide ${k + 1} of ${pages.length} in the course ("${cur.doc.name}", page ${cur.page}).${t ? ` Topic: ${t.name}.` : ""}\nText on the slide:\n${cur.text}`, live: [m.note.trim() && `The student's side note: ${m.note}`, m.items.some((i) => i.k === "t") && `The student's text boxes: ${m.items.flatMap((i) => (i.k === "t" ? [i.v] : [])).join(" | ")}`].filter(Boolean).join("\n"), image: () => snapshot(cur.doc.id, cur.page, m.items) }; } }, [cur?.key]);
  const has = (key: string) => { const m = marks?.[key]; return !!m && (m.items.length > 0 || !!m.note.trim()); }, q = find.trim().toLowerCase();
  const shown = useMemo(() => pages.map((p, i) => ({ ...p, i })).filter((p) => (!q || p.text.toLowerCase().includes(q)) && (!only || has(p.key))), [pages, q, only, only && marks]);
  if (!cur) return <Empty title={tx("No slides")} description={tx("Add slides in Overview.")} />;
  const room = () => (root.current?.querySelector(".stage")?.clientWidth ?? 0) - 240, icon = { variant: "ghost", shape: "square", size: "sm" } as const, colors = tool === "hl" ? LIGHT : INK;
  return (
    <main ref={root} className="flex h-[calc(100dvh-3.25rem-1px)] flex-col max-md:h-[calc(100dvh-6.5rem-2px)]">
      <div role="toolbar" aria-label={tx("Slide tools")} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-kumo-hairline px-3 py-1.5">
        <div className="flex items-center gap-0.5"><Button {...icon} icon={SidebarSimpleIcon} aria-label={tx("Slide list")} aria-pressed={ui.list} title={tx("Slide list")} className={cn(ui.list && "bg-kumo-fill")} onClick={() => setUi({ ...ui, list: !ui.list })} />
          <Button {...icon} icon={CaretLeftIcon} aria-label={tx("Previous slide")} title={tx("Previous (←)")} disabled={!k} onClick={() => show(k - 1)} /><PageBox n={k + 1} of={pages.length} go={(n) => show(n - 1)} /><Button {...icon} icon={CaretRightIcon} aria-label={tx("Next slide")} title={tx("Next (→)")} disabled={k === pages.length - 1} onClick={() => show(k + 1)} /></div>
        <div className="flex items-center gap-0.5">{TOOLS.map(([t, name, key, Icon]) => <Button key={t} {...icon} icon={Icon} aria-label={tx(name)} title={`${tx(name)} (${key})`} aria-pressed={tool === t} className={cn(tool === t && "bg-kumo-contrast text-kumo-inverse hover:bg-kumo-contrast hover:text-kumo-inverse")} onClick={() => setUi({ ...ui, tool: t })} />)}</div>
        {kind && <div className="flex items-center gap-1.5">{colors.map(([c, name], i) => <button key={c} type="button" aria-label={tx(name)} title={tx(name)} aria-pressed={ui.color[kind] === i} onClick={() => setUi({ ...ui, color: { ...ui.color, [kind]: i } })} className={cn("size-5 cursor-pointer rounded-full ring-1 ring-kumo-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kumo-brand", ui.color[kind] === i && "ring-2 ring-kumo-contrast ring-offset-2 ring-offset-kumo-canvas")} style={{ background: c }} />)}
          <span className="ml-1.5 flex">{[tx("Small"), tx("Medium"), tx("Large")].map((name, i) => <button key={name} type="button" aria-label={tx(name)} title={tx(name)} aria-pressed={ui.size[kind] === i} onClick={() => setUi({ ...ui, size: { ...ui.size, [kind]: i } })} className={cn("grid size-7 cursor-pointer place-items-center rounded-md focus-visible:outline-2 focus-visible:outline-kumo-brand", ui.size[kind] === i && "bg-kumo-fill")}><i className="rounded-full bg-kumo-contrast" style={{ width: 5 + i * 4, height: 5 + i * 4 }} /></button>)}</span></div>}
        <div className="flex items-center gap-0.5"><Button {...icon} icon={ArrowUUpLeftIcon} aria-label={tx("Undo")} title={tx("Undo (Ctrl+Z)")} disabled={!h?.back.length} onClick={() => step("back")} /><Button {...icon} icon={ArrowUUpRightIcon} aria-label={tx("Redo")} title={tx("Redo (Ctrl+Shift+Z)")} disabled={!h?.next.length} onClick={() => step("next")} /><Button {...icon} icon={TrashIcon} aria-label={tx("Clear drawings on this slide")} title={tx("Clear this slide")} disabled={!mine.items.length} onClick={() => setItems(cur.key, [])} /></div>
        <div className="ml-auto flex items-center gap-0.5"><Button {...icon} icon={MinusIcon} aria-label={tx("Zoom out")} title={tx("Zoom out (-)")} onClick={() => scale(zoom / 1.25)} /><Button variant="ghost" size="sm" className="w-13 tabular-nums" title={tx("Fit (0)")} onClick={() => scale(1)}>{zoom === 1 ? tx("Fit") : Math.round(zoom * 100) + "%"}</Button><Button {...icon} icon={PlusIcon} aria-label={tx("Zoom in")} title={tx("Zoom in (+)")} onClick={() => scale(zoom * 1.25)} />
          <Button {...icon} icon={NoteIcon} aria-label={tx("Side note")} title={tx("Side note")} aria-pressed={ui.notes} className={cn(ui.notes && "bg-kumo-fill")} onClick={() => setUi({ ...ui, notes: !ui.notes })} /><Button {...icon} icon={CornersOutIcon} aria-label={tx("Full screen")} title={tx("Full screen (F)")} onClick={full} /></div>
      </div>
      {failed && <p role="alert" className="bg-kumo-danger-tint px-4 py-1.5 text-sm text-kumo-danger">{tx("Your last change could not be saved. Check that OpenStudy is still running.")}</p>}
      <div className="relative flex min-h-0 flex-1">
        {ui.list && <aside aria-label={tx("Slide list")} style={{ width: ui.listW }} className="relative flex max-w-[80vw] min-w-32 shrink flex-col border-r border-kumo-hairline bg-kumo-canvas max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-10 max-md:shadow-xl">
          <div className="flex flex-col gap-2 p-2.5"><Input size="sm" type="search" aria-label={tx("Search slides")} placeholder={tx("Search slides")} value={find} onChange={(e) => setFind(e.target.value)} /><Checkbox label={tx("With my notes")} checked={only} onCheckedChange={(c) => setOnly(!!c)} /></div>
          <List items={shown} at={k} has={has} show={show} empty={q ? tx("No slide contains that.") : tx("You haven't written on any slides yet.")} />
          <Grip side="right" label={tx("slide list")} width={ui.listW} set={(listW) => setUi({ ...ui, listW })} min={130} max={() => ui.listW + room()} normal={200} />
        </aside>}
        <Stage key={cur.key} doc={cur.doc.id} page={cur.page} ratio={cur.doc.ratios[cur.page - 1]} zoom={zoom} onZoom={scale} items={mine.items} tool={marks ? tool : "move"} color={kind ? colors[ui.color[kind]][0] : ""} size={kind ? SIZES[kind][ui.size[kind]] : 0} change={(items) => setItems(cur.key, items)} />
        {ui.notes && <aside aria-label={tx("Side note")} style={{ width: ui.notesW }} className="relative flex min-w-36 shrink flex-col border-l border-kumo-hairline bg-kumo-base max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:h-2/5 max-md:!w-auto max-md:border-t">
          <textarea aria-label={tx("Your note for this slide")} value={mine.note} onChange={(e) => write(cur.key, { ...mine, note: e.target.value })} placeholder={tx("Your note for this slide")} className="flex-1 resize-none bg-transparent p-4 outline-none placeholder:text-kumo-placeholder" />
          <span className="max-md:hidden"><Grip side="left" label={tx("side note")} width={ui.notesW} set={(notesW) => setUi({ ...ui, notesW })} min={150} max={() => ui.notesW + room()} normal={280} /></span>
        </aside>}
      </div>
    </main>
  );
}

function PageBox({ n, of, go }: { n: number; of: number; go: (n: number) => void }) {
  const [v, set] = useState(String(n)); useEffect(() => set(String(n)), [n]);
  const done = () => { const x = parseInt(v); if (x) go(x); set(String(n)); };
  return <span className="flex items-center gap-1.5 px-1 text-sm tabular-nums"><input aria-label={tx("Slide number")} inputMode="numeric" value={v} onChange={(e) => set(e.target.value)} onBlur={done} onFocus={(e) => e.target.select()} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="w-11 rounded-md bg-kumo-control px-1.5 py-1 text-right ring-1 ring-kumo-line outline-none focus:ring-2 focus:ring-kumo-brand" /><span className="text-kumo-subtle">{tx("of {n}", { n: of })}</span></span>;
}

function List({ items, at, has, show, empty }: { items: { key: string; i: number; page: number; doc: { id: string; ratios: number[] } }[]; at: number; has: (k: string) => boolean; show: (n: number) => void; empty: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const b = box.current!, e = b.querySelector<HTMLElement>("[aria-current]"); if (!e) return; const r = e.getBoundingClientRect(), o = b.getBoundingClientRect(); if (r.top < o.top || r.bottom > o.bottom) b.scrollTop += r.top - o.top - o.height / 3; }, [at, items]);
  return <div ref={box} className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(min(130px,100%),1fr))] content-start gap-2.5 overflow-y-auto px-2.5 pb-4">
    {items.length ? items.map((p) => <button key={p.key} type="button" onClick={() => show(p.i)} aria-current={p.i === at ? "true" : undefined} aria-label={tx("Slide {n}", { n: p.i + 1 })} className="group cursor-pointer text-left focus-visible:outline-none">
      <span className="block overflow-hidden rounded-[5px] ring-1 ring-kumo-line group-hover:ring-kumo-contrast group-focus-visible:ring-2 group-focus-visible:ring-kumo-brand group-aria-[current]:ring-2 group-aria-[current]:ring-kumo-contrast"><Thumb doc={p.doc.id} page={p.page} ratio={p.doc.ratios[p.page - 1]} /></span>
      <span className="mt-0.5 flex justify-between text-xs text-kumo-subtle tabular-nums">{p.i + 1}{has(p.key) && <PenIcon size={12} aria-label={tx("Has notes")} />}</span></button>) : <p className="text-sm text-kumo-subtle">{empty}</p>}
  </div>;
}

function Stage({ doc, page, ratio, zoom, onZoom, items, tool, color, size, change }: { doc: string; page: number; ratio: number; zoom: number; onZoom: (z: number) => void; items: Mark[]; tool: Tool; color: string; size: number; change: (m: Mark[]) => void }) {
  const stage = useRef<HTMLDivElement>(null), paper = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), words = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<[number, number]>(), [draft, setDraft] = useState<Stroke>(), [error, setError] = useState(""), pen = useRef(false), now = useRef(items), typing = useRef<TextNote | null>(null), [newText, setNewText] = useState<TextNote>();
  now.current = items;
  const w = box ? Math.max(180, (ratio > 1 ? Math.min(box[0], 1000) : Math.min(box[0], box[1] / ratio)) * zoom) : 0, sharp = Math.round(w);
  useLayoutEffect(() => { const s = stage.current!, o = new ResizeObserver(() => setBox([s.clientWidth - 32, s.clientHeight - 32])); o.observe(s); return () => o.disconnect(); }, []);
  useEffect(() => { const s = stage.current!, f = (e: WheelEvent) => { if (e.ctrlKey) { e.preventDefault(); onZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }; s.addEventListener("wheel", f, { passive: false }); return () => s.removeEventListener("wheel", f); });
  useEffect(() => {
    if (!sharp) return; let off = false, task: { cancel(): void } | undefined, text: TextLayer | undefined;
    const t = setTimeout(async () => {
      try {
        const p = await (await openDoc(doc)).getPage(page); if (off) return;
        const base = p.getViewport({ scale: 1 }).width, v = p.getViewport({ scale: (sharp / base) * Math.min(devicePixelRatio, 3) }), c = document.createElement("canvas");
        c.width = v.width; c.height = v.height; const r = p.render({ canvas: c, viewport: v, background: "#fff" }); task = r; await r.promise; if (off || !canvas.current) return;
        canvas.current.width = c.width; canvas.current.height = c.height; canvas.current.getContext("2d")!.drawImage(c, 0, 0);
        const l = words.current!; l.replaceChildren(); l.style.setProperty("--total-scale-factor", String(sharp / base));
        text = new TextLayer({ textContentSource: p.streamTextContent(), container: l, viewport: p.getViewport({ scale: sharp / base }) }); await text.render();
      } catch (e) { if (!off && !/Cancel|Abort/.test((e as Error).name)) setError(tx("This slide could not be shown.")); }
    }, canvas.current?.width === 300 ? 0 : 120);
    return () => { off = true; clearTimeout(t); task?.cancel(); text?.cancel(); };
  }, [doc, page, sharp]);
  const at = (e: { clientX: number; clientY: number }) => { const b = paper.current!.getBoundingClientRect(); return [((e.clientX - b.left) * 1000) / b.width, ((e.clientY - b.top) * 1000) / b.width].map((n) => Math.round(n * 10) / 10); };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || tool === "move") return;
    if (e.pointerType === "pen") pen.current = true; if (pen.current && e.pointerType === "touch") return; // resting a palm must not draw
    const wasTyping = document.activeElement?.classList.contains("stick"); e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur();
    const [x, y] = at(e);
    if (tool === "text") { if (!wasTyping) { const n: TextNote = { k: "t", x: Math.min(x, 960), y: Math.max(0, y - 12), s: size, c: color, v: "" }; typing.current = n; setNewText(n); } return; }
    const el = e.currentTarget, id = e.pointerId; el.setPointerCapture(id);
    if (tool === "erase") {
      let left = now.current; const rub = (m: { clientX: number; clientY: number }) => { const [x, y] = at(m), hit = (document.elementFromPoint(m.clientX, m.clientY)?.closest(".stick") as HTMLElement | null)?.dataset.i; const n = left.filter((i) => (i.k === "t" ? hit === undefined || now.current[+hit] !== i : !isNear(i, x, y))); if (n.length < left.length) { left = n; setHidden(new Set(now.current.filter((i) => !n.includes(i)))); } };
      rub(e); el.onpointermove = (m) => m.pointerId === id && rub(m); el.onlostpointercapture = () => { el.onpointermove = el.onlostpointercapture = null; setHidden(new Set()); if (left.length < now.current.length) change(left); }; return;
    }
    const s: Stroke = { k: tool === "hl" ? "h" : "p", c: color, s: size, a: [x, y] }; setDraft({ ...s });
    el.onpointermove = (m) => { if (m.pointerId !== id) return; const l = m.getCoalescedEvents?.() ?? []; for (const c of l.length ? l : [m]) { const [x, y] = at(c), n = s.a.length; if (Math.hypot(x - s.a[n - 2], y - s.a[n - 1]) > 1.2) s.a.push(x, y); } setDraft({ ...s }); };
    el.onlostpointercapture = () => { el.onpointermove = el.onlostpointercapture = null; const xs = s.a.filter((_, i) => !(i % 2)), ys = s.a.filter((_, i) => i % 2), a = Math.min(...xs), b = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys);
      if (s.k === "h" && b - a > 30 && hi - lo < Math.max(12, (b - a) * 0.08)) { const y = Math.round((lo + hi) * 5) / 10; s.a = [a, y, b, y]; } // straighten highlights along a line of text
      setDraft(undefined); change([...now.current, s]); };
  };
  const [hidden, setHidden] = useState<Set<Mark>>(new Set());
  const strokes = [...items.filter((i): i is Stroke => i.k !== "t" && !hidden.has(i)), ...(draft ? [draft] : [])].sort((a, b) => +(a.k === "p") - +(b.k === "p"));
  return (
    <div ref={stage} className="stage flex min-w-52 flex-1 overflow-auto bg-kumo-recessed p-4">
      {error ? <p className="m-auto text-kumo-subtle">{error}</p> : <div ref={paper} className="paper" onPointerDown={down} onMouseDown={(e) => { if (tool !== "move" && !(e.target as Element).closest(".stick[contenteditable=true]")) e.preventDefault(); /* keep focus in a new text box */ }} style={{ width: w, height: w * ratio, cursor: { move: "auto", pen: "crosshair", hl: "crosshair", text: "text", erase: "cell" }[tool], touchAction: tool === "move" || tool === "text" ? "auto" : "none" }}>
        <canvas ref={canvas} role="img" aria-label={tx("Slide {n}", { n: page })} />
        <div ref={words} className="textLayer" style={{ pointerEvents: tool === "move" ? "auto" : "none", userSelect: tool === "move" ? "text" : "none" }} />
        <svg viewBox={`0 0 1000 ${1000 * ratio}`} preserveAspectRatio="none" aria-hidden>{strokes.map((s, i) => <path key={i} d={pathOf(s.a)} stroke={s.c} strokeWidth={s.s} />)}</svg>
        {items.map((m, i) => m.k === "t" && !hidden.has(m) && <Stick key={`${i}${m.x}${m.y}${m.v}`} i={i} note={m} ratio={ratio} paper={paper} erase={tool === "erase"} save={(n) => change(n ? now.current.map((x) => (x === m ? n : x)) : now.current.filter((x) => x !== m))} />)}
        {newText && <Stick key="new" fresh note={newText} ratio={ratio} paper={paper} erase={false} save={(n) => { setNewText(undefined); if (n) change([...now.current, n]); }} />}
      </div>}
    </div>
  );
}

function Stick({ note, ratio, paper, erase, save, fresh, i }: { note: TextNote; ratio: number; paper: React.RefObject<HTMLDivElement | null>; erase: boolean; save: (n: TextNote | null) => void; fresh?: boolean; i?: number }) {
  const ref = useRef<HTMLDivElement>(null), done = useRef(false), saver = useRef(save); saver.current = save;
  const finish = () => { const e = ref.current; if (!e || e.contentEditable !== "true" || done.current) return; done.current = true; e.contentEditable = "false"; const v = e.innerText.replace(/\n$/, ""); if (v !== note.v || fresh) saver.current(v.trim() ? { ...note, v } : null); done.current = false; };
  const type = () => { const e = ref.current!; e.contentEditable = "true"; e.focus(); const s = getSelection()!; s.selectAllChildren(e); s.collapseToEnd(); };
  useLayoutEffect(() => { ref.current!.textContent = note.v; if (fresh) type(); return finish; }, []);
  return <div ref={ref} className="stick" data-i={i} role="textbox" aria-label={tx("Text on slide")} style={{ left: note.x / 10 + "%", top: note.y / (10 * ratio) + "%", fontSize: note.s / 10 + "cqw", color: note.c, pointerEvents: erase ? "auto" : undefined }}
    onBlur={finish} onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.blur(); }} onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}
    onPointerDown={(e) => {
      const el = e.currentTarget; if (erase) return; e.stopPropagation(); if (el.contentEditable === "true") return; e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur();
      const b = paper.current!.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let to: TextNote | null = null; el.setPointerCapture(e.pointerId);
      el.onpointermove = (m) => { const dx = m.clientX - x0, dy = m.clientY - y0; if (!to && Math.hypot(dx, dy) < 5) return; to = { ...note, x: Math.max(0, Math.min(970, note.x + (dx * 1000) / b.width)), y: Math.max(0, Math.min(1000 * ratio - 20, note.y + (dy * 1000) / b.width)) }; el.style.left = to.x / 10 + "%"; el.style.top = to.y / (10 * ratio) + "%"; };
      el.onlostpointercapture = () => { el.onpointermove = el.onlostpointercapture = null; if (to) saver.current(to); else type(); };
    }} />;
}
