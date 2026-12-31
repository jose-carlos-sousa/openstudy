import { locale, num, plural, tx, txServer } from "../lib/i18n.ts";
import { Banner, Button, Empty, Input, InputArea, Loader } from "@cloudflare/kumo";
import { PaperclipIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useCourse } from "../App.tsx";
import { Markdown, Refs } from "../components/Markdown.tsx";
import { Confirm, JobStatus, Page, Title, indentKeys } from "../components/ui.tsx";
import { edit, get, getExams, remove, useData } from "../lib/db.ts";
import { type Blueprint, gradeExam, readFormat, scored, total, useJob, writeExam } from "../lib/generate.ts";
import { readPdf } from "../lib/pdf.ts";
import { useScreen } from "../lib/screen.ts";
import type { Exam } from "../lib/types.ts";
import { Options } from "./Quiz.tsx";

const kindName = { choice: "multiple choice", written: "written" };

export function Exams() {
  const { course, openSettings } = useCourse(), exams = useData(() => getExams(course.id), [course.id]), job = useJob(course.id), [, go] = useLocation(), file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(course.examFormat ?? ""), [past, setPast] = useState<{ name: string; text: string }>(), [plan, setPlan] = useState<Blueprint>(), [busy, setBusy] = useState(false), [error, setError] = useState(""), [del, setDel] = useState<Exam>();
  useScreen({ name: tx("exam setup"), prompts: [], read: () => ({ page: "The page where the student describes their exam format.", live: "Description so far:\n" + text }) }, [text]);
  const attach = async (f?: File) => { if (!f) return; setError(""); try { const t = (await readPdf(f)).texts.join("\n").trim(); if (t.length < 50) throw new Error(tx("it has no readable text")); setPast({ name: f.name, text: t }); } catch (e) { setError(tx("{name} could not be used: {why}.", { name: f.name, why: (e as Error).message })); } };
  const read = async () => { setBusy(true); setError(""); try { void edit("courses", course.id, (c) => { c.examFormat = text; }); setPlan(await readFormat(text, past?.text ?? "", course.topics)); } catch (e) { setError(txServer((e as Error).message)); } setBusy(false); };
  const change = (k: number, p: Partial<Blueprint["sections"][number]>) => setPlan({ ...plan!, sections: plan!.sections.map((s, i) => (i === k ? { ...s, ...p } : s)) });
  const sum = plan?.sections.reduce((a, s) => a + s.count * s.points, 0) ?? 0, ok = plan?.sections.length && plan.sections.every((s) => s.count >= 1 && s.count <= 60 && s.points >= 0);
  if (!course.topics.length) return <Page><Empty title={tx("No topics yet")} description={tx("A practice exam needs the topics from your slides. They are made in Overview.")} contents={<Button onClick={() => go(`/c/${course.id}`)}>{tx("Go to Overview")}</Button>} /></Page>;
  return (
    <Page>
      <Title>{tx("Practice exam")}</Title><p className="mt-1.5 mb-8 text-kumo-subtle">{tx("Describe your real exam and get one like it, marked with feedback.")}</p>
      <div className="mb-8 empty:hidden"><JobStatus course={course.id} onSettings={openSettings} /></div>
      {!plan ? (
        <form onSubmit={(e) => { e.preventDefault(); void read(); }}>
          <InputArea label={tx("What is your exam like?")} value={text} onValueChange={setText} minRows={5} autoResize maxRows={16} placeholder={tx("2 hours, 20 points. Part 1: 20 multiple-choice questions, 0.5 points each, wrong answers lose a quarter. Part 2: one practical case with 5 linked questions.")} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" loading={busy} disabled={!text.trim() || job?.running}>{tx("Continue")}</Button>
            {past ? <span className="flex items-center gap-1 text-sm">{past.name}<Button size="sm" variant="ghost" shape="square" icon={XIcon} aria-label={tx("Remove past exam")} onClick={() => setPast(undefined)} /></span> : <Button variant="ghost" icon={PaperclipIcon} onClick={() => file.current?.click()}>{tx("Attach a past exam")}</Button>}
            <input ref={file} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        </form>
      ) : (
        <section aria-label={tx("Check the structure")}>
          <h2 className="font-semibold">{tx("Is this right?")}</h2>
          {plan.guesses.length > 0 && <div className="mt-1.5 text-kumo-subtle"><p>{tx("Your description didn't say, so I assumed:")}</p><ul className="list-disc pl-5">{plan.guesses.map((g) => <li key={g}>{g}</li>)}</ul></div>}
          <ul className="mt-5 divide-y divide-kumo-hairline border-y border-kumo-hairline">
            {plan.sections.map((s, k) => <li key={k} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 py-4">
              <div className="min-w-56 flex-1"><p className="font-medium">{s.title}</p><p className="text-sm text-kumo-subtle">{s.linked ? tx("Linked, ") : ""}{tx(kindName[s.kind])}{s.kind === "choice" ? tx(", {n} options", { n: s.options }) : ""}{s.penalty ? tx(", wrong answers lose {n}", { n: num(s.penalty) }) : ""}. {s.brief}</p></div>
              <div className="flex items-end gap-2"><Input className="w-20" size="sm" type="number" min={1} max={60} label={tx("Questions")} value={s.count} onChange={(e) => change(k, { count: Math.floor(+e.target.value) })} /><Input className="w-20" size="sm" type="number" min={0} step="any" label={tx("Points each")} value={s.points} onChange={(e) => change(k, { points: +e.target.value })} /><Button size="sm" variant="ghost" shape="square" icon={TrashIcon} aria-label={tx("Remove {name}", { name: s.title })} disabled={plan.sections.length === 1} onClick={() => setPlan({ ...plan, sections: plan.sections.filter((_, i) => i !== k) })} /></div>
            </li>)}
          </ul>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4"><Input className="w-24" size="sm" type="number" min={0} max={600} label={tx("Minutes")} value={plan.minutes} onChange={(e) => setPlan({ ...plan, minutes: +e.target.value })} /><p className="tabular-nums">{tx("{n} points in total", { n: num(sum) })}</p></div>
          <div className="mt-6 flex gap-2"><Button variant="primary" disabled={!ok || job?.running} onClick={() => { const p = plan; setPlan(undefined); void writeExam(course.id, p, past?.text ?? "", (e) => { if (location.pathname === `/c/${course.id}/exam`) go(`/c/${course.id}/exam/${e}`); }); }}>{tx("Write this exam")}</Button><Button variant="secondary" onClick={() => setPlan(undefined)}>{tx("Change description")}</Button></div>
        </section>
      )}
      {error && <Banner className="mt-4" variant="error" title={error} />}
      {!!exams?.length && <><h2 className="mt-14 mb-2 font-semibold">{tx("Your exams")}</h2><ul className="divide-y divide-kumo-hairline border-y border-kumo-hairline">{exams.map((e) => <li key={e.id} className="flex items-center gap-3 py-2.5"><Link href={`/c/${course.id}/exam/${e.id}`} className="min-w-0 flex-1 hover:underline"><span className="block truncate font-medium">{e.title}</span><span className="block text-sm text-kumo-subtle">{new Date(e.createdAt).toLocaleDateString(locale(), { day: "numeric", month: "long" })}, {plural(e.sections.reduce((a, s) => a + s.items.length, 0), "question")}</span></Link><span className="shrink-0 text-sm tabular-nums">{e.marks ? tx("{a} of {b}", { a: num(scored(e)), b: num(total(e)) }) : e.submittedAt ? tx("Not marked yet") : e.startedAt ? tx("In progress") : tx("Not started")}</span><Button size="sm" variant="ghost" shape="square" icon={TrashIcon} aria-label={tx("Delete {name}", { name: e.title })} onClick={() => setDel(e)} /></li>)}</ul></>}
      {del && <Confirm title={tx("Delete this exam?")} text={tx("Your answers and marks for it are deleted too.")} action={tx("Delete exam")} onClose={() => setDel(undefined)} onYes={() => void remove("exams", del.id)} />}
    </Page>
  );
}

export function ExamView() {
  const { exam: id } = useParams<{ exam: string }>(), { course } = useCourse(), stored = useData(() => get("exams", id), [id]);
  const [answers, setAnswers] = useState<Exam["answers"]>({}), [busy, setBusy] = useState(false), [error, setError] = useState(""), [ask, setAsk] = useState(false), [clock, setClock] = useState(Date.now()), latest = useRef(answers), loaded = useRef("");
  latest.current = answers;
  const e = stored, items = e?.sections.flatMap((s) => s.items) ?? [], running = !!e?.startedAt && !e.submittedAt, left = e?.minutes && e.startedAt ? e.startedAt + e.minutes * 60_000 - clock : Infinity;
  useEffect(() => { if (e && loaded.current !== e.id) { loaded.current = e.id; setAnswers(e.answers); } }, [e]);
  useEffect(() => { if (!running) return; const t = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(t); }, [running]);
  const mark = async () => { setBusy(true); setError(""); try { const x = (await get("exams", id))!, marks = await gradeExam(x); await edit("exams", id, (y) => { y.marks = marks; }); scrollTo(0, 0); } catch (x) { setError(txServer((x as Error).message)); } setBusy(false); };
  const submit = async () => { const a = latest.current; await edit("exams", id, (x) => { x.answers = a; x.submittedAt = Date.now(); }); await mark(); };
  useEffect(() => { if (running && left <= 0 && loaded.current && !busy) void submit(); }, [running, left <= 0]);
  const set = (k: string, v: number | string) => { const a = { ...latest.current, [k]: v }; latest.current = a; setAnswers(a); void edit("exams", id, (x) => { if (!x.submittedAt) x.answers = a; }, true); };
  useScreen({ name: e ? (e.marks ? tx("results of {name}", { name: e.title }) : e.title) : "exam", prompts: e?.marks ? [tx("What should I study next?")] : [], read: () => ({ page: !e ? "" : !e.startedAt ? "The practice exam has not started, and its questions are hidden." : `${e.marks ? "Marked practice exam" : "Practice exam in progress: only clarify what questions mean"}.\n` + e.sections.map((s) => `## ${s.title}\n${s.scenario ?? ""}\n${s.items.map((i, n) => `${n + 1}. ${i.q}\n${i.options?.join(" | ") ?? ""}\nStudent's answer: ${i.options ? i.options[latest.current[i.id] as number] ?? "(none)" : latest.current[i.id] || "(none)"}${e.marks ? `\nMarks: ${e.marks[i.id]?.points} of ${i.points}. ${e.marks[i.id]?.feedback}\nCorrect: ${i.options ? i.options[i.answer!] : i.model}` : ""}`).join("\n\n")}`).join("\n\n").slice(0, 60_000) }) }, [e]);
  if (stored === undefined) return <Page><Loader /></Page>;
  if (!e) return <Page><Title>{tx("This exam was deleted")}</Title><p className="mt-2"><Link href={`/c/${course.id}/exam`} className="text-kumo-link underline">{tx("Practice exams")}</Link></p></Page>;
  if (!e.startedAt) return (
    <Page><Title>{e.title}</Title><p className="mt-1.5 text-kumo-subtle">{plural(items.length, "question")}, {tx("{n} points", { n: num(total(e)) })}, {e.minutes ? plural(e.minutes, "minute") : tx("no time limit")}.</p>
      <ul className="mt-6 divide-y divide-kumo-hairline border-y border-kumo-hairline">{e.sections.map((s, i) => <li key={i} className="flex justify-between gap-4 py-2.5"><span>{s.title}</span><span className="text-kumo-subtle tabular-nums">{plural(s.items.length, "question")}, {tx("{n} points", { n: num(s.items.reduce((a, x) => a + x.points, 0)) })}</span></li>)}</ul>
      <p className="mt-6 text-kumo-subtle">{e.minutes ? tx("The timer keeps going if you leave, and the exam is handed in when it runs out.") + " " : ""}{tx("Answers are saved as you type.")}</p>
      <Button className="mt-6" variant="primary" size="lg" onClick={() => { setClock(Date.now()); void edit("exams", id, (x) => { x.startedAt = Date.now(); }); scrollTo(0, 0); }}>{tx("Start exam")}</Button></Page>
  );
  const blank = items.filter((i) => answers[i.id] === undefined || answers[i.id] === "").length, s = Math.max(0, Math.floor(left / 1000));
  return (
    <Page>
      <Title>{e.marks ? tx("{a} of {b} points", { a: num(scored(e)), b: num(total(e)) }) : e.title}</Title>
      {e.marks && <p className="mt-1.5 text-kumo-subtle">{e.title}. {tx("Written answers were marked by AI, so treat those points as a guide.")}</p>}
      {busy && <p className="mt-6 flex items-center gap-3" role="status"><Loader size="sm" />{tx("Marking your answers")}</p>}
      {error && <Banner className="mt-6" variant="error" title={error} description={tx("Your answers are saved.")} action={<Button size="sm" onClick={() => void mark()}>{tx("Mark again")}</Button>} />}
      {e.submittedAt && !e.marks && !busy && !error && <Banner className="mt-6" title={tx("Handed in, but not marked yet")} action={<Button size="sm" variant="primary" onClick={() => void mark()}>{tx("Mark it")}</Button>} />}
      {e.sections.map((sec, si) => (
        <section key={si} className="mt-12"><h2 className="border-b border-kumo-hairline pb-2 text-lg font-semibold">{sec.title}</h2>
          {sec.penalty > 0 && !e.marks && <p className="mt-2 text-sm text-kumo-subtle">{tx("Each wrong answer loses {n}. Click your answer again to clear it.", { n: num(sec.penalty) })}</p>}
          {sec.scenario && <Markdown className="mt-5 rounded-lg bg-kumo-base p-5 ring-1 ring-kumo-hairline">{sec.scenario}</Markdown>}
          <ol>{sec.items.map((q, n) => { const m = e.marks?.[q.id], a = answers[q.id]; return (
            <li key={q.id} className="mt-9"><div className="mb-1 flex justify-between text-sm text-kumo-subtle"><span>{tx("Question {n}", { n: n + 1 })}</span><span className={"tabular-nums " + (m ? (m.points >= q.points ? "text-kumo-success" : m.points <= 0 ? "text-kumo-danger" : "text-kumo-warning") : "")}>{m ? tx(q.points === 1 ? "{a} of {b} point" : "{a} of {b} points", { a: num(m.points), b: num(q.points) }) : tx(q.points === 1 ? "{n} point" : "{n} points", { n: num(q.points) })}</span></div>
              <Markdown>{q.q}</Markdown>
              {q.options ? <Options options={q.options} order={q.options.map((_, k) => k)} pick={a as number | undefined} answer={e.submittedAt ? q.answer : undefined} onPick={(k) => { if (a === k) { const { [q.id]: _, ...r } = latest.current; latest.current = r; setAnswers(r); void edit("exams", id, (x) => { x.answers = r; }); } else set(q.id, k); }} />
                : <textarea aria-label={tx("Answer to question {n} of {name}", { n: n + 1, name: sec.title })} readOnly={!!e.submittedAt} spellCheck={false} value={(a as string) ?? ""} onKeyDown={indentKeys} title={e.submittedAt ? undefined : tx("Tab indents. Press Escape, then Tab, to move on.")} onChange={(ev) => set(q.id, ev.target.value)} placeholder={e.submittedAt ? tx("Not answered") : tx("Your answer")} className="mt-4 block min-h-36 w-full resize-y rounded-lg bg-kumo-control px-3.5 py-3 font-mono text-[0.85rem] leading-relaxed ring-1 ring-kumo-line outline-none [field-sizing:content] placeholder:text-kumo-placeholder focus:ring-2 focus:ring-kumo-brand" />}
              {m && <div className="mt-4 border-l-2 border-kumo-line pl-4"><Markdown>{m.feedback}</Markdown>{q.model && <details className="mt-3"><summary className="cursor-pointer font-medium">{tx("Model answer")}</summary><Markdown className="mt-2">{q.model}</Markdown></details>}<div className="mt-2"><Refs refs={q.refs} /></div></div>}
            </li>); })}</ol>
        </section>
      ))}
      {!e.submittedAt && <div className="sticky bottom-4 z-10 mt-14 flex items-center justify-between gap-4 rounded-lg bg-kumo-base px-4 py-3 shadow-lg ring-1 ring-kumo-line"><span className={"text-lg font-semibold tabular-nums " + (left < 300_000 ? "text-kumo-danger" : "")}>{left === Infinity ? tx("No time limit") : `${s >= 3600 ? Math.floor(s / 3600) + ":" : ""}${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`}</span><span className="flex items-center gap-4"><span className="text-sm text-kumo-subtle max-sm:hidden">{blank ? tx("{n} not answered", { n: blank }) : tx("All answered")}</span><Button variant="primary" loading={busy} onClick={() => (blank ? setAsk(true) : void submit())}>{tx("Hand in")}</Button></span></div>}
      {ask && <Confirm title={tx("Hand in now?")} text={tx("{q} not answered. You cannot change your answers after this.", { q: plural(blank, "question") })} action={tx("Hand in")} onClose={() => setAsk(false)} onYes={() => void submit()} />}
    </Page>
  );
}
