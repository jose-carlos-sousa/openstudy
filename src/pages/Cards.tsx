import { plural, tx } from "../lib/i18n.ts";
import { Button, Checkbox, Dialog, Empty, InputArea, Select, Tabs } from "@cloudflare/kumo";
import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "wouter";
import { useCourse } from "../App.tsx";
import { Markdown, Refs } from "../components/Markdown.tsx";
import { JobStatus, Page, Title } from "../components/ui.tsx";
import { daysAway, grade, isDue } from "../lib/cards.ts";
import { edit, put, remove, uid } from "../lib/db.ts";
import { build, moreCards, useJob } from "../lib/generate.ts";
import { useScreen } from "../lib/screen.ts";
import type { Flashcard } from "../lib/types.ts";

const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
interface Session { queue: string[]; total: number; missed: string[] }

export function Cards() {
  const { course, cards, openSettings } = useCourse(), job = useJob(course.id), [params] = useSearchParams(), [, go] = useLocation(), one = params.get("topic");
  const [off, setOff] = useState<Set<string>>(() => new Set(one ? course.topics.filter((t) => t.id !== one).map((t) => t.id) : [])), [size, setSize] = useState("20"), [session, setSession] = useState<Session>(), [form, setForm] = useState<Partial<Flashcard>>();
  const ts = course.topics.filter((t) => cards.some((c) => c.topicId === t.id)), on = ts.filter((t) => !off.has(t.id)), pool = cards.filter((c) => !off.has(c.topicId)), due = pool.filter((c) => isDue(c));
  const from = due.length ? due : pool, n = size === "all" ? from.length : Math.min(+size, from.length), next = Math.min(...pool.map((c) => c.due ?? 0)), away = daysAway(next);
  // Cards seen before come first, then new ones.
  const start = () => { const ids = shuffle(from).sort((a, b) => +(a.due === undefined) - +(b.due === undefined)).slice(0, n).map((c) => c.id); setSession({ queue: ids, total: ids.length, missed: [] }); };
  useScreen(session ? null : { name: tx("flashcards"), prompts: [], read: () => ({ page: "Flashcards by topic:\n" + ts.map((t) => { const c = cards.filter((c) => c.topicId === t.id); return `${t.name}: ${c.length} cards, ${c.filter((x) => isDue(x)).length} to review now`; }).join("\n") }) }, [cards, !session]);
  const editor = form && <CardForm card={form} close={() => setForm(undefined)} />;
  if (session) return <><Run s={session} set={setSession} edit={setForm} paused={!!form} />{editor}</>;
  if (!cards.length) return <Page>{job ? <JobStatus course={course.id} onSettings={openSettings} /> : course.topics.length ? <Empty title={tx("No flashcards yet")} description={tx("Write them from your slides, or add your own.")} contents={<div className="flex gap-2"><Button variant="primary" onClick={() => void (course.topics.every((t) => t.carded) ? moreCards(course.id, course.topics.map((t) => t.id)) : build(course.id))}>{tx("Write flashcards")}</Button><Button onClick={() => setForm({})}>{tx("Add a card")}</Button></div>} /> : <Empty title={tx("No topics yet")} description={tx("Your slides need to be split into topics first.")} contents={<Button onClick={() => go(`/c/${course.id}`)}>{tx("Go to Overview")}</Button>} />}{editor}</Page>;
  return (
    <Page>
      <div className="flex items-start justify-between gap-4"><div><Title>{tx("Flashcards")}</Title><p className="mt-1.5 text-kumo-subtle">{tx("Cards you know come back after longer and longer breaks. Cards you forget come back right away.")}</p></div><Button variant="secondary" onClick={() => setForm({ topicId: on[0]?.id })}>{tx("Add a card")}</Button></div>
      <div className="mt-8 empty:hidden"><JobStatus course={course.id} onSettings={openSettings} /></div>
      <fieldset className="mt-8"><legend className="mb-2 flex w-full items-center justify-between font-semibold">{tx("Topics")}<Button size="sm" variant="ghost" onClick={() => setOff(on.length === ts.length ? new Set(ts.map((t) => t.id)) : new Set())}>{on.length === ts.length ? tx("Clear all") : tx("Select all")}</Button></legend>
        <ul className="divide-y divide-kumo-hairline border-y border-kumo-hairline">{ts.map((t) => { const c = cards.filter((c) => c.topicId === t.id), d = c.filter((x) => isDue(x)).length; return <li key={t.id} className="flex items-center justify-between gap-4 py-2.5"><Checkbox label={t.name} checked={!off.has(t.id)} onCheckedChange={(v) => { const s = new Set(off); if (v) s.delete(t.id); else s.add(t.id); setOff(s); }} /><span className="shrink-0 text-sm text-kumo-subtle tabular-nums">{d ? tx("{a} of {b} to review", { a: d, b: c.length }) : tx("{q}, none to review", { q: plural(c.length, "card") })}</span></li>; })}</ul></fieldset>
      <div className="mt-8 flex items-center gap-3"><span className="font-semibold">{tx("Length")}</span><Tabs variant="segmented" value={size} onValueChange={setSize} tabs={["10", "20", "50", "all"].map((v) => ({ value: v, label: v === "all" ? tx("All") : v }))} /></div>
      {pool.length > 0 && !due.length && <p className="mt-6 text-kumo-subtle">{away <= 1 ? tx("Nothing to review today. The next cards come back tomorrow.") : tx("Nothing to review today. The next cards come back in {n} days.", { n: away })}</p>}
      <div className="mt-8 flex flex-wrap items-center gap-3"><Button variant={due.length || !pool.length ? "primary" : "secondary"} size="lg" disabled={!n} onClick={start}>{!n ? tx("Pick a topic") : due.length ? tx("Review {q}", { q: plural(n, "card") }) : tx("Practise anyway")}</Button><Button variant="ghost" size="lg" disabled={!on.length || job?.running} onClick={() => void moreCards(course.id, on.map((t) => t.id))}>{tx("Write more cards")}</Button></div>
      {editor}
    </Page>
  );
}

function Run({ s, set, edit: change, paused }: { s: Session; set: (s?: Session) => void; edit: (c: Flashcard) => void; paused: boolean }) {
  const { course, cards } = useCourse(), queue = s.queue.filter((id) => cards.some((c) => c.id === id)), card = cards.find((c) => c.id === queue[0]), [shown, setShown] = useState(false), missed = s.missed.filter((id) => cards.some((c) => c.id === id));
  const answer = (knew: boolean) => {
    if (!card || !shown) return;
    const rest = queue.slice(1); if (!knew) rest.splice(4, 0, card.id);
    void edit("cards", card.id, (c) => { Object.assign(c, grade(c, knew)); });
    setShown(false); set({ ...s, queue: rest, missed: knew || missed.includes(card.id) ? missed : [...missed, card.id] });
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!card || paused || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest("input,textarea,select,[role=dialog]")) return;
      if (!shown && (e.key === " " || e.key === "Enter") && !(e.target as Element).closest("button,a")) { e.preventDefault(); setShown(true); }
      else if (shown && (e.key === "1" || e.key === "2")) answer(e.key === "2");
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  });
  useScreen(card ? { name: tx("this flashcard"), prompts: shown ? [tx("Explain this"), tx("Help me remember it")] : [tx("Give me a hint")], read: () => ({ page: `Flashcard\nFront: ${card.front}\nBack: ${card.back}`, live: shown ? "The student can see the back." : "The student has NOT turned the card yet and cannot see the back." }) }
    : { name: tx("flashcard results"), prompts: missed.length ? [tx("Help me with the ones I forgot")] : [], read: () => ({ page: `Session finished. Forgotten at least once:\n${missed.map((id) => cards.find((c) => c.id === id)!).map((c) => `${c.front}\n${c.back}`).join("\n\n") || "none"}` }) }, [card?.id, card?.back, card?.front, shown]);
  if (!card) return (
    <Page><Title>{tx("Done, {q} reviewed", { q: plural(s.total, "card") })}</Title>
      {missed.length ? <><p className="mt-1.5 mb-6 text-kumo-subtle">{tx("You forgot these at least once:")}</p><ul className="divide-y divide-kumo-hairline border-y border-kumo-hairline">{missed.map((id) => cards.find((c) => c.id === id)!).map((c) => <li key={c.id} className="py-4"><Markdown className="font-medium">{c.front}</Markdown><Markdown className="mt-1.5 text-kumo-subtle">{c.back}</Markdown><div className="mt-1.5"><Refs refs={c.refs} /></div></li>)}</ul></> : <p className="mt-1.5 text-kumo-subtle">{tx("You knew every one.")}</p>}
      <Button className="mt-8" variant="primary" onClick={() => set()}>{tx("Back to flashcards")}</Button></Page>
  );
  return (
    <Page>
      <div className="mb-6 flex items-center justify-between gap-4 text-sm text-kumo-subtle"><span>{course.topics.find((t) => t.id === card.topicId)?.name}</span><span className="flex shrink-0 items-center gap-1 tabular-nums"><span className="mr-2">{tx("{n} left", { n: queue.length })}</span><Button size="sm" variant="ghost" onClick={() => change(card)}>{tx("Edit")}</Button><Button size="sm" variant="ghost" onClick={() => set()}>{tx("End")}</Button></span></div>
      <div className="flex min-h-72 flex-col justify-center rounded-xl bg-kumo-base px-6 py-10 ring-1 ring-kumo-line sm:px-12" aria-live="polite">
        <Markdown className="text-xl font-medium">{card.front}</Markdown>
        {shown && <div className="mt-6 border-t border-kumo-hairline pt-6"><Markdown className="text-lg">{card.back}</Markdown><div className="mt-4"><Refs refs={card.refs} /></div></div>}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {shown ? <><Button variant="secondary" size="lg" onClick={() => answer(false)}>{tx("Forgot")}</Button><Button variant="primary" size="lg" onClick={() => answer(true)}>{tx("Knew it")}</Button><span className="text-sm text-kumo-subtle max-sm:hidden">{tx("or press 1 and 2")}</span></>
          : <><Button variant="primary" size="lg" onClick={() => setShown(true)}>{tx("Show answer")}</Button><span className="text-sm text-kumo-subtle max-sm:hidden">{tx("or press space")}</span></>}
      </div>
    </Page>
  );
}

function CardForm({ card, close }: { card: Partial<Flashcard>; close: () => void }) {
  const { course } = useCourse(), [front, setFront] = useState(card.front ?? ""), [back, setBack] = useState(card.back ?? ""), [topic, setTopic] = useState(card.topicId ?? course.topics[0].id);
  const save = () => {
    const v = { front: front.trim(), back: back.trim(), topicId: topic }, id = card.id ?? uid();
    if (card.id) void edit("cards", id, (c) => { Object.assign(c, v); }); else void put("cards", id, { id, courseId: course.id, refs: [], ...v });
    close();
  };
  return (
    <Dialog.Root open onOpenChange={(o) => !o && close()}>
      <Dialog size="lg" className="p-6"><Dialog.Title className="mb-4 text-lg font-semibold">{card.id ? tx("Edit card") : tx("Add a card")}</Dialog.Title>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <InputArea label={tx("Front")} value={front} onChange={(e) => setFront(e.target.value)} rows={3} />
          <InputArea label={tx("Back")} value={back} onChange={(e) => setBack(e.target.value)} rows={4} />
          <Select label={tx("Topic")} value={topic} onValueChange={(v) => setTopic(v as string)} items={Object.fromEntries(course.topics.map((t) => [t.id, t.name]))} />
          <div className="mt-2 flex gap-2">{card.id && <Button type="button" variant="secondary-destructive" onClick={() => { void remove("cards", card.id!); close(); }}>{tx("Delete card")}</Button>}<Button type="button" className="ml-auto" variant="secondary" onClick={close}>{tx("Cancel")}</Button><Button type="submit" variant="primary" disabled={!front.trim() || !back.trim()}>{card.id ? tx("Save changes") : tx("Add card")}</Button></div>
        </form></Dialog>
    </Dialog.Root>
  );
}
