import { num, plural, tx, txServer } from "../lib/i18n.ts";
import { Banner, Button, Input, LayerCard, Loader, Select } from "@cloudflare/kumo";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Connect, LimitNote } from "../components/Connect.tsx";
import { Drop, Page, Thumb, Title } from "../components/ui.tsx";
import { getCourses, getDocs, getQuestions, put, remove, uid, useData } from "../lib/db.ts";
import { build } from "../lib/generate.ts";
import { useModels } from "../lib/models.ts";
import { saveSettings, useSettings } from "../lib/settings.ts";
import { addFile, bare } from "../lib/pdf.ts";

export function Home() {
  const rows = useData(async () => Promise.all((await getCourses()).map(async (c) => ({ c, docs: await getDocs(c.id), qs: await getQuestions(c.id) }))), []);
  if (!rows) return <Page><Loader /></Page>;
  if (!rows.length) return <NewCourse first />;
  return (
    <Page wide>
      <div className="mb-8 flex items-center justify-between"><Title>{tx("Your courses")}</Title><Link href="/new" asChild><Button variant="primary" icon={PlusIcon}>{tx("New course")}</Button></Link></div>
      <ul className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ c, docs, qs }) => { const pages = docs.reduce((a, d) => a + d.texts.length, 0), right = qs.filter((q) => q.last === 1).length; return (
          <li key={c.id}><Link href={`/c/${c.id}`} className="group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-kumo-brand">
            <div className="flex aspect-[16/10] items-center overflow-hidden rounded-lg bg-white ring-1 ring-kumo-line transition-shadow group-hover:shadow-md">{docs[0] && <Thumb doc={docs[0].id} page={1} ratio={docs[0].ratios[0]} />}</div>
            <h2 className="mt-3 font-semibold">{c.name}</h2>
            <p className="text-sm text-kumo-subtle">{plural(pages, "slide")}{qs.length ? tx(", {a} of {b} questions right", { a: right, b: qs.length }) : ""}</p>
          </Link></li>); })}
      </ul>
    </Page>
  );
}

export function NewCourse({ first }: { first?: boolean }) {
  const [name, setName] = useState(""), [files, setFiles] = useState<File[]>([]), [step, setStep] = useState(""), [error, setError] = useState(""), [, go] = useLocation(), { list, model } = useModels(), { material } = useSettings();
  const add = (f: File[]) => { setFiles((o) => [...o, ...f.filter((x) => !o.some((y) => y.name === x.name && y.size === x.size))]); setError(""); };
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    const id = uid();
    try {
      setStep(tx("Saving")); await put("courses", id, { id, name: name.trim() || bare(files[0].name), createdAt: Date.now(), topics: [] });
      for (const [i, f] of files.entries()) try { await addFile(id, f, i, setStep); } catch (x) { throw new Error(tx("{name} could not be added: {why}.", { name: f.name, why: txServer((x as Error).message).replace(/\.$/, "") })); }
      void build(id); // waits for OpenCode to start, and explains if no model is connected
      go(`/c/${id}`);
    } catch (x) { await remove("courses", id).catch(() => {}); setStep(""); setError(txServer((x as Error).message)); }
  };
  return (
    <Page>
      <Title>{first ? tx("Turn your slides into a study plan") : tx("New course")}</Title>
      <p className="mt-2 mb-8 text-kumo-subtle">{tx("Add the slides from one course. You get topics, notes and quizzes, and practice exams in the format you describe.")}</p>
      <form onSubmit={create} className="flex flex-col gap-6">
        <Drop onFiles={add} small={files.length > 0} disabled={!!step} />
        {files.length > 0 && (
          <ol className="-mt-2 divide-y divide-kumo-hairline">
            {files.map((f, i) => <li key={f.name + f.size} className="flex items-center gap-3 py-1.5"><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-sm text-kumo-subtle tabular-nums">{num(Math.round(f.size / 1e5) / 10)} MB</span><Button type="button" size="sm" variant="ghost" shape="square" icon={XIcon} aria-label={tx("Remove {name}", { name: f.name })} disabled={!!step} onClick={() => setFiles(files.filter((_, k) => k !== i))} /></li>)}
          </ol>
        )}
        <Input label={tx("Course name")} value={name} onChange={(e) => setName(e.target.value)} placeholder={files[0] ? bare(files[0].name) : tx("Linear algebra")} />
        <Select className="w-full" label={tx("Write my study material in")} value={material} onValueChange={(v) => saveSettings({ material: v as typeof material })} items={{ slides: tx("Same as slides"), en: "English", pt: "Português" }} />
        {list && !model && <LayerCard><LayerCard.Primary className="p-5"><h2 className="font-semibold">{tx("Connect an AI")}</h2><p className="mt-1 mb-5 text-kumo-subtle">{tx("It writes the notes and questions. It uses your own OpenCode login.")}</p><Connect /></LayerCard.Primary></LayerCard>}
        <LimitNote />
        {error && <Banner variant="error" title={error} />}
        <div className="flex items-center gap-4"><Button type="submit" variant="primary" size="lg" disabled={!files.length || !!step} loading={!!step}>{tx("Create course")}</Button><span className="min-w-0 truncate text-sm text-kumo-subtle" role="status">{step || (model && files.length ? tx("Uses {name}", { name: model.name }) : "")}</span></div>
      </form>
    </Page>
  );
}
