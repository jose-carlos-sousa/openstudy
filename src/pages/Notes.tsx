import { tx } from "../lib/i18n.ts";
import { Empty } from "@cloudflare/kumo";
import { Link, useParams } from "wouter";
import { useCourse } from "../App.tsx";
import { Markdown } from "../components/Markdown.tsx";
import { Page, Title } from "../components/ui.tsx";
import { inView, useScreen } from "../lib/screen.ts";

export function Notes() {
  const { course } = useCourse(), { topic } = useParams<{ topic?: string }>(), ts = course.topics.filter((t) => t.notes), k = Math.max(0, ts.findIndex((t) => t.id === topic)), t = ts[k], next = ts[k + 1], base = `/c/${course.id}/notes/`;
  useScreen({ name: t ? tx("notes, {name}", { name: t.name }) : tx("notes"), prompts: t ? [tx("Explain this more simply"), tx("Quiz me on this")] : [], read: () => ({ page: t ? `Notes on "${t.name}":\n${t.notes!.replace(/\[\d+\]\(#ref[^)]*\)/g, "")}` : "No notes yet.", live: "In view right now:\n" + inView() }) }, [t?.id, t?.notes]);
  if (!t) return <Page><Empty title={tx("No notes yet")} description={tx("Notes appear here as each topic is written. Check progress in Overview.")} /></Page>;
  return (
    <div className="mx-auto flex w-full max-w-5xl">
      <nav aria-label={tx("Topics")} className="sticky top-13 hidden max-h-[calc(100dvh-3.25rem)] w-60 shrink-0 self-start overflow-y-auto py-10 pl-5 xl:block">
        {ts.map((x) => <Link key={x.id} href={base + x.id} aria-current={x === t ? "page" : undefined} className="block rounded-md px-2.5 py-1.5 text-sm text-kumo-subtle hover:text-kumo-default aria-[current=page]:bg-kumo-recessed aria-[current=page]:text-kumo-default">{x.name}</Link>)}
      </nav>
      <Page>
        <select aria-label={tx("Topic")} value={t.id} onChange={(e) => history.pushState(null, "", base + e.target.value)} className="mb-6 w-full rounded-md bg-kumo-control px-3 py-2 ring-1 ring-kumo-line xl:hidden">{ts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <Title>{t.name}</Title><p className="mt-1.5 mb-8 text-kumo-subtle">{t.summary}</p>
        <Markdown className="max-w-[70ch] text-base">{t.notes!}</Markdown>
        <div className="mt-12 flex flex-wrap justify-between gap-4 border-t border-kumo-hairline pt-5"><Link href={`/c/${course.id}/quiz?topic=${t.id}`} className="text-kumo-link hover:underline">{tx("Quiz this topic")}</Link>{next && <Link href={base + next.id} className="text-kumo-link hover:underline">{tx("Next: {name}", { name: next.name })}</Link>}</div>
      </Page>
    </div>
  );
}
