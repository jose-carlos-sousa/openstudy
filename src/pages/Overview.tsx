import { plural, tx, txServer } from "../lib/i18n.ts";
import { Button, DropdownMenu, Input, Dialog, Banner } from "@cloudflare/kumo";
import { DotsThreeIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useCourse } from "../App.tsx";
import { Confirm, Drop, JobStatus, Page, Title } from "../components/ui.tsx";
import { edit, remove } from "../lib/db.ts";
import { build, unfinished, useJob } from "../lib/generate.ts";
import { addFile } from "../lib/pdf.ts";
import type { Doc } from "../lib/types.ts";

export function Overview() {
  const { course, docs, questions, cards, openSettings } = useCourse(), job = useJob(course.id), [, go] = useLocation();
  const [ask, setAsk] = useState<"course" | Doc>(), [rename, setRename] = useState<string>(), [step, setStep] = useState(""), [error, setError] = useState("");
  const right = questions.filter((q) => q.last === 1).length, tried = questions.filter((q) => q.last !== undefined).length, base = `/c/${course.id}`;
  const add = async (files: File[]) => {
    setError("");
    try { let n = Math.max(-1, ...docs.map((d) => d.order)); for (const f of files) await addFile(course.id, f, ++n, setStep); void build(course.id); } catch (e) { setError(tx("That file could not be added: {why}.", { why: txServer((e as Error).message).replace(/\.$/, "") })); }
    setStep("");
  };
  return (
    <Page>
      <div className="flex items-start justify-between gap-4">
        <div><Title>{course.name}</Title><p className="mt-1.5 text-kumo-subtle">{tried ? tx("{a} of {b} questions right on your last try.", { a: right, b: questions.length }) : questions.length ? tx("{q} ready. Start with a quiz to see where you stand.", { q: plural(questions.length, "question") }) : tx("Your notes and questions will appear here.")}</p></div>
        <DropdownMenu><DropdownMenu.Trigger render={<Button variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={tx("Course options")} />} /><DropdownMenu.Content align="end"><DropdownMenu.Item icon={PencilSimpleIcon} onClick={() => setRename(course.name)}>{tx("Rename")}</DropdownMenu.Item><DropdownMenu.Item icon={TrashIcon} variant="danger" onClick={() => setAsk("course")}>{tx("Delete course")}</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu>
      </div>
      {questions.length > 0 && <div className="mt-6 flex flex-wrap gap-2"><Link href={base + "/quiz"} asChild><Button variant="primary">{tx("Start a quiz")}</Button></Link><Link href={base + "/exam"} asChild><Button variant="secondary">{tx("Practice exam")}</Button></Link></div>}
      <div className="mt-8 empty:hidden"><JobStatus course={course.id} onSettings={openSettings} /></div>
      {!job && docs.length > 0 && unfinished(course, docs) && <Banner className="mt-8" title={course.topics.length ? tx("Some topics are not finished") : tx("Your study material is not written yet")} action={<Button size="sm" variant="primary" onClick={() => void build(course.id)}>{course.topics.length ? tx("Continue") : tx("Write them")}</Button>} />}
      {course.topics.length > 0 && (
        <ul className="mt-8 divide-y divide-kumo-hairline border-y border-kumo-hairline">
          {course.topics.map((t) => { const qs = questions.filter((q) => q.topicId === t.id), n = (v: 0 | 1) => qs.filter((q) => q.last === v).length; return (
            <li key={t.id} className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[1fr_170px]">
              <div>
                <h2 className="font-semibold">{t.name}</h2><p className="mt-0.5 text-kumo-subtle">{t.summary}</p>
                <div className="mt-2 flex gap-4 text-sm">{t.notes && <Link href={`${base}/notes/${t.id}`} className="text-kumo-link hover:underline">{tx("Notes")}</Link>}<Link href={`${base}/slides/${t.refs[0].doc}/${t.refs[0].page}`} className="text-kumo-link hover:underline">{tx("Slides")}</Link>{cards.some((c) => c.topicId === t.id) && <Link href={`${base}/cards?topic=${t.id}`} className="text-kumo-link hover:underline">{tx("Flashcards")}</Link>}{qs.length > 0 && <Link href={`${base}/quiz?topic=${t.id}`} className="text-kumo-link hover:underline">{tx("Quiz")}</Link>}</div>
              </div>
              {qs.length > 0 && <div className="sm:pt-1"><div className="flex flex-wrap gap-1" aria-hidden>{[...qs].sort((a, b) => (b.last ?? -1) - (a.last ?? -1)).map((q) => <i key={q.id} className={`size-2.5 rounded-[3px] ${q.last === 1 ? "bg-kumo-success" : q.last === 0 ? "bg-kumo-danger" : "bg-kumo-fill"}`} />)}</div><p className="mt-1.5 text-sm text-kumo-subtle">{n(1) + n(0) ? tx("{a} right, {b} missed", { a: n(1), b: n(0) }) : tx("Not tried yet")}</p></div>}
            </li>); })}
        </ul>
      )}
      <h2 className="mt-12 mb-3 font-semibold">{tx("Slides")}</h2>
      <ul className="mb-4 divide-y divide-kumo-hairline">
        {docs.map((d) => <li key={d.id} className="flex items-center gap-3 py-1.5"><Link href={`${base}/slides/${d.id}/1`} className="min-w-0 flex-1 truncate hover:underline">{d.name}</Link><span className="text-sm text-kumo-subtle tabular-nums">{plural(d.texts.length, "slide")}</span><Button size="sm" variant="ghost" shape="square" icon={TrashIcon} aria-label={tx("Delete {name}", { name: d.name })} disabled={job?.running} onClick={() => setAsk(d)} /></li>)}
      </ul>
      <Drop small onFiles={add} disabled={!!step || job?.running} />
      <p className="mt-2 text-sm text-kumo-subtle" role="status">{step}</p>{error && <Banner className="mt-2" variant="error" title={error} />}
      {ask === "course" && <Confirm title={tx("Delete {name}?", { name: course.name })} text={tx("This deletes its slides, your annotations, notes, flashcards, quizzes and exams from this computer.")} action={tx("Delete course")} onClose={() => setAsk(undefined)} onYes={() => { job?.stop(); go("/"); void remove("courses", course.id); }} />}
      {ask && ask !== "course" && <Confirm title={tx("Delete {name}?", { name: ask.name })} text={tx("This also deletes your annotations on it, and topics that only use these slides.")} action={tx("Delete slides")} onClose={() => setAsk(undefined)} onYes={() => void remove("docs", ask.id)} />}
      <Dialog.Root open={rename !== undefined} onOpenChange={(o) => !o && setRename(undefined)}>
        <Dialog size="sm" className="p-6"><Dialog.Title className="mb-4 text-lg font-semibold">{tx("Rename course")}</Dialog.Title>
          <form onSubmit={(e) => { e.preventDefault(); const v = rename?.trim(); if (v) void edit("courses", course.id, (c) => { c.name = v; }); setRename(undefined); }}><Input label={tx("Course name")} value={rename ?? ""} onChange={(e) => setRename(e.target.value)} /><div className="mt-6 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setRename(undefined)}>{tx("Cancel")}</Button><Button type="submit" variant="primary">{tx("Rename")}</Button></div></form></Dialog>
      </Dialog.Root>
    </Page>
  );
}
