import { plural, tx } from "../lib/i18n.ts";
import { Button, Checkbox, Empty, Tabs } from "@cloudflare/kumo";
import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "wouter";
import { useCourse } from "../App.tsx";
import { Markdown, Refs } from "../components/Markdown.tsx";
import { JobStatus, Page, Title } from "../components/ui.tsx";
import { edit } from "../lib/db.ts";
import { moreQuestions, useJob } from "../lib/generate.ts";
import { useScreen } from "../lib/screen.ts";
import type { Question } from "../lib/types.ts";

const shuffle = <T,>(a: T[]) => { a = [...a]; for (let i = a.length; i-- > 1; ) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
type Card = Question & { order: number[]; pick?: number };
const deal = (qs: Question[]): Card[] => shuffle(qs).map((q) => ({ ...q, order: shuffle(q.options.map((_, i) => i)) }));

export function Quiz() {
  const { course, questions, openSettings } = useCourse(), job = useJob(course.id), [params] = useSearchParams(), [, go] = useLocation(), one = params.get("topic");
  const ts = course.topics.filter((t) => questions.some((q) => q.topicId === t.id));
  const [off, setOff] = useState<Set<string>>(() => new Set(one ? ts.filter((t) => t.id !== one).map((t) => t.id) : [])), [size, setSize] = useState("10"), [missed, setMissed] = useState(false), [cards, setCards] = useState<Card[]>(), [i, setI] = useState(0);
  const on = ts.filter((t) => !off.has(t.id)), pool = questions.filter((q) => !off.has(q.topicId) && (!missed || q.last === 0)), n = size === "all" ? pool.length : Math.min(+size, pool.length);
  // Untried and missed questions come before ones already answered correctly.
  const start = () => { setCards(shuffle(deal(shuffle(pool).sort((a, b) => (a.last ?? 0) - (b.last ?? 0)).slice(0, n)))); setI(0); };
  useScreen(cards ? null : { name: tx("quiz setup"), prompts: [tx("What should I study next?")], read: () => ({ page: "Results by topic:\n" + ts.map((t) => { const q = questions.filter((q) => q.topicId === t.id); return `${t.name}: ${q.filter((x) => x.last === 1).length} right, ${q.filter((x) => x.last === 0).length} missed, ${q.filter((x) => x.last === undefined).length} not tried`; }).join("\n") }) }, [questions, !cards]);
  if (cards) return <Run cards={cards} i={i} setI={setI} update={setCards} restart={(qs) => { setCards(deal(qs)); setI(0); }} end={() => setCards(undefined)} />;
  if (!ts.length) return <Page>{job ? <JobStatus course={course.id} onSettings={openSettings} /> : <Empty title={tx("No questions yet")} description={tx("Questions are written for each topic. Start that in Overview.")} contents={<Button onClick={() => go(`/c/${course.id}`)}>{tx("Go to Overview")}</Button>} />}</Page>;
  return (
    <Page>
      <Title>{tx("Quiz")}</Title><p className="mt-1.5 text-kumo-subtle">{tx("Every answer is explained straight away.")}</p>
      <div className="mt-8 empty:hidden"><JobStatus course={course.id} onSettings={openSettings} /></div>
      <fieldset className="mt-8"><legend className="mb-2 flex w-full items-center justify-between font-semibold">{tx("Topics")}<Button size="sm" variant="ghost" onClick={() => setOff(on.length === ts.length ? new Set(ts.map((t) => t.id)) : new Set())}>{on.length === ts.length ? tx("Clear all") : tx("Select all")}</Button></legend>
        <ul className="divide-y divide-kumo-hairline border-y border-kumo-hairline">{ts.map((t) => <li key={t.id} className="flex items-center justify-between gap-4 py-2.5"><Checkbox label={t.name} checked={!off.has(t.id)} onCheckedChange={(c) => { const s = new Set(off); if (c) s.delete(t.id); else s.add(t.id); setOff(s); }} /><span className="shrink-0 text-sm text-kumo-subtle tabular-nums">{plural(questions.filter((q) => q.topicId === t.id).length, "question")}</span></li>)}</ul></fieldset>
      <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="flex items-center gap-3"><span className="font-semibold">{tx("Length")}</span><Tabs variant="segmented" value={size} onValueChange={setSize} tabs={["5", "10", "20", "all"].map((v) => ({ value: v, label: v === "all" ? tx("All") : v }))} /></div>
        <Checkbox label={tx("Only questions I missed")} checked={missed} onCheckedChange={(c) => setMissed(!!c)} />
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-3"><Button variant="primary" size="lg" disabled={!n} onClick={start}>{n ? tx("Start {q}", { q: plural(n, "question") }) : missed && on.length ? tx("No missed questions") : tx("Pick a topic")}</Button><Button variant="ghost" size="lg" disabled={!on.length || job?.running} onClick={() => void moreQuestions(course.id, on.map((t) => t.id))}>{tx("Write more questions")}</Button></div>
    </Page>
  );
}

function Run({ cards, i, setI, update, restart, end }: { cards: Card[]; i: number; setI: (n: number) => void; update: (c: Card[]) => void; restart: (q: Question[]) => void; end: () => void }) {
  const { course } = useCourse(), q = cards[i], done = !q, answered = q?.pick !== undefined, wrong = cards.filter((c) => c.pick !== undefined && c.pick !== c.answer);
  const choose = (k: number) => { if (answered) return; update(cards.map((c, n) => (n === i ? { ...c, pick: k } : c))); void edit("questions", q.id, (x) => { x.last = k === q.answer ? 1 : 0; }); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (done || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest("input,textarea,select,[role=dialog]")) return;
      const k = q.order[+e.key - 1];
      if (k !== undefined && !answered) choose(k); else if (e.key === "Enter" && answered && !(e.target as Element).closest("button,a")) { e.preventDefault(); setI(i + 1); }
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  });
  useEffect(() => scrollTo(0, 0), [i]);
  useScreen(done ? { name: tx("quiz results"), prompts: wrong.length ? [tx("Explain what I got wrong")] : [], read: () => ({ page: `Quiz finished: ${cards.length - wrong.length} of ${cards.length} right.\nMissed:\n${wrong.map((w) => `Q: ${w.q}\nChose: ${w.options[w.pick!]}\nCorrect: ${w.options[w.answer]}\nWhy: ${w.why}`).join("\n\n")}` }) }
    : { name: tx("this question"), prompts: answered ? [tx("Explain the answer")] : [tx("Give me a hint")], read: () => ({ page: `Practice question:\n${q.q}\nOptions as shown:\n${q.order.map((k, n) => `${n + 1}. ${q.options[k]}`).join("\n")}\nCorrect option (for you): ${q.options[q.answer]}\nExplanation: ${q.why}`, live: answered ? `The student chose "${q.options[q.pick!]}", which is ${q.pick === q.answer ? "right" : "wrong"}. The answer is now visible.` : "The student has NOT answered yet and cannot see the correct option." }) }, [i, answered, done]);
  if (done) return (
    <Page><Title>{tx("{a} of {b} right", { a: cards.length - wrong.length, b: cards.length })}</Title>
      {wrong.length ? <><p className="mt-1.5 mb-6 text-kumo-subtle">{tx("Worth another look:")}</p><ul className="divide-y divide-kumo-hairline border-y border-kumo-hairline">{wrong.map((w) => <li key={w.id} className="py-4"><Markdown>{w.q}</Markdown><div className="mt-2 text-kumo-subtle"><Markdown>{w.options[w.answer]}</Markdown></div><div className="mt-1.5"><Refs refs={w.refs} /></div></li>)}</ul></> : <p className="mt-1.5 text-kumo-subtle">{tx("Nothing missed.")}</p>}
      <div className="mt-8 flex gap-2">{wrong.length > 0 && <Button variant="primary" onClick={() => restart(wrong)}>{tx("Retry missed")}</Button>}<Button variant={wrong.length ? "secondary" : "primary"} onClick={end}>{tx("New quiz")}</Button></div></Page>
  );
  return (
    <Page>
      <div className="mb-6 flex items-center justify-between text-sm text-kumo-subtle"><span>{course.topics.find((t) => t.id === q.topicId)?.name}</span><span className="flex items-center gap-3 tabular-nums">{tx("{a} of {b}", { a: i + 1, b: cards.length })}<Button size="sm" variant="ghost" onClick={end}>{tx("End quiz")}</Button></span></div>
      <Markdown className="text-lg">{q.q}</Markdown>
      <Options options={q.options} order={q.order} pick={q.pick} answer={answered ? q.answer : undefined} onPick={choose} />
      <div aria-live="polite">{answered && <div className="mt-6"><p className={"font-semibold " + (q.pick === q.answer ? "text-kumo-success" : "text-kumo-danger")}>{q.pick === q.answer ? tx("Right") : tx("Not quite")}</p><Markdown className="mt-1">{q.why}</Markdown><div className="mt-2"><Refs refs={q.refs} /></div><Button className="mt-6" variant="primary" size="lg" autoFocus onClick={() => setI(i + 1)}>{i + 1 < cards.length ? tx("Next question") : tx("See result")}</Button></div>}</div>
    </Page>
  );
}

export function Options({ options, order, pick, answer, onPick }: { options: string[]; order: number[]; pick?: number; answer?: number; onPick?: (k: number) => void }) {
  return (
    <div className="mt-6 flex flex-col gap-2">
      {order.map((k, n) => { const right = answer === k, wrong = answer !== undefined && pick === k && !right, on = pick === k && answer === undefined; return (
        <button key={k} type="button" disabled={answer !== undefined} aria-pressed={pick === k} onClick={() => onPick?.(k)}
          className={`flex w-full items-baseline gap-3 rounded-lg px-4 py-3 text-left ring-1 transition-shadow focus-visible:ring-2 focus-visible:ring-kumo-brand focus-visible:outline-none ${right ? "bg-kumo-success-tint ring-kumo-success" : wrong ? "bg-kumo-danger-tint ring-kumo-danger" : on ? "bg-kumo-base ring-2 ring-kumo-contrast" : "bg-kumo-base ring-kumo-line enabled:cursor-pointer enabled:hover:ring-kumo-contrast"}`}>
          <span className="text-sm text-kumo-subtle tabular-nums">{n + 1}</span><Markdown className="min-w-0 flex-1">{options[k]}</Markdown>{(right || wrong) && <span className={"shrink-0 text-sm font-medium " + (right ? "text-kumo-success" : "text-kumo-danger")}>{right ? tx("Correct") : tx("Your answer")}</span>}
        </button>); })}
    </div>
  );
}
