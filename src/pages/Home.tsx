import { Banner, Button, Input, LayerCard, Loader } from "@cloudflare/kumo";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Connect } from "../components/Connect.tsx";
import { Drop, Page, Thumb, Title, plural } from "../components/ui.tsx";
import { deleteCourse, getCourses, getDocs, getQuestions, put, uid, useData } from "../lib/db.ts";
import { build } from "../lib/generate.ts";
import { useModels } from "../lib/models.ts";
import { addPdf } from "../lib/pdf.ts";

export function Home() {
  const rows = useData(async () => Promise.all((await getCourses()).map(async (c) => ({ c, docs: await getDocs(c.id), qs: await getQuestions(c.id) }))), []);
  if (!rows) return <Page><Loader /></Page>;
  if (!rows.length) return <NewCourse first />;
  return (
    <Page wide>
      <div className="mb-8 flex items-center justify-between"><Title>Your courses</Title><Link href="/new" asChild><Button variant="primary" icon={PlusIcon}>New course</Button></Link></div>
      <ul className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ c, docs, qs }) => { const pages = docs.reduce((a, d) => a + d.texts.length, 0), right = qs.filter((q) => q.last === 1).length; return (
          <li key={c.id}><Link href={`/c/${c.id}`} className="group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-kumo-brand">
            <div className="flex aspect-[16/10] items-center overflow-hidden rounded-lg bg-white ring-1 ring-kumo-line transition-shadow group-hover:shadow-md">{docs[0] && <Thumb doc={docs[0].id} page={1} ratio={docs[0].ratios[0]} />}</div>
            <h2 className="mt-3 font-semibold">{c.name}</h2>
            <p className="text-sm text-kumo-subtle">{plural(pages, "slide")}{qs.length ? `, ${right} of ${qs.length} questions right` : ""}</p>
          </Link></li>); })}
      </ul>
    </Page>
  );
}

export function NewCourse({ first }: { first?: boolean }) {
  const [name, setName] = useState(""), [files, setFiles] = useState<File[]>([]), [step, setStep] = useState(""), [error, setError] = useState(""), [, go] = useLocation(), { list, model } = useModels();
  const add = (f: File[]) => { setFiles((o) => [...o, ...f.filter((x) => !o.some((y) => y.name === x.name && y.size === x.size))]); setError(""); };
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    const id = uid(); void navigator.storage?.persist?.();
    try {
      setStep("Saving"); await put("courses", { id, name: name.trim() || files[0].name.replace(/\.pdf$/i, ""), createdAt: Date.now(), topics: [] });
      for (const [i, f] of files.entries()) try { await addPdf(id, f, i, (n, t) => setStep(`Reading ${f.name}, page ${n} of ${t}`)); } catch (x) { throw new Error(x instanceof DOMException ? "Your browser is out of storage space for this site." : `${f.name} could not be added: ${(x as Error).message}.`); }
      if (model) void build(id);
      go(`/c/${id}`);
    } catch (x) { await deleteCourse(id).catch(() => {}); setStep(""); setError((x as Error).message); }
  };
  return (
    <Page>
      <Title>{first ? "Turn your slides into a study plan" : "New course"}</Title>
      <p className="mt-2 mb-8 text-kumo-subtle">Add the slides from one course. You get topics, notes and quizzes, and practice exams in the format you describe.</p>
      <form onSubmit={create} className="flex flex-col gap-6">
        <Drop onFiles={add} small={files.length > 0} disabled={!!step} />
        {files.length > 0 && (
          <ol className="-mt-2 divide-y divide-kumo-hairline">
            {files.map((f, i) => <li key={f.name + f.size} className="flex items-center gap-3 py-1.5"><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-sm text-kumo-subtle tabular-nums">{(f.size / 1e6).toFixed(1)} MB</span><Button type="button" size="sm" variant="ghost" shape="square" icon={XIcon} aria-label={`Remove ${f.name}`} disabled={!!step} onClick={() => setFiles(files.filter((_, k) => k !== i))} /></li>)}
          </ol>
        )}
        <Input label="Course name" value={name} onChange={(e) => setName(e.target.value)} placeholder={files[0]?.name.replace(/\.pdf$/i, "") ?? "Linear algebra"} />
        {list && !model && <LayerCard><LayerCard.Primary className="p-5"><h2 className="font-semibold">Connect an AI</h2><p className="mt-1 mb-5 text-kumo-subtle">It writes the notes and questions. You use your own account with any of these providers.</p><Connect /></LayerCard.Primary></LayerCard>}
        {error && <Banner variant="error" title={error} />}
        <div className="flex items-center gap-4"><Button type="submit" variant="primary" size="lg" disabled={!files.length || !!step} loading={!!step}>Create course</Button><span className="min-w-0 truncate text-sm text-kumo-subtle" role="status">{step || (model && files.length ? `Uses ${model.name}` : "")}</span></div>
      </form>
    </Page>
  );
}
