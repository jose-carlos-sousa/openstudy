import { tx } from "../lib/i18n.ts";
import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useLocation, useParams } from "wouter";
import { useCourse } from "../App.tsx";
import type { Ref } from "../lib/types.ts";

export function RefLink({ r }: { r: Ref }) {
  // The same running number as in the slide viewer, whatever order files were added in.
  const { docs } = useCourse(), at = docs.findIndex((d) => d.id === r.doc), n = docs.slice(0, at).reduce((a, d) => a + d.texts.length, 0) + r.page;
  const { id } = useParams<{ id: string }>(), [, go] = useLocation(), to = `/c/${id}/slides/${r.doc}/${r.page}`;
  if (at < 0) return null;
  return <a className="ref" href={to} title={tx("Open slide {n}", { n })} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(to); }}>{n}</a>;
}
export const Refs = ({ refs }: { refs: Ref[] }) => refs.length ? <span className="text-sm text-kumo-subtle">{tx("Slides")} {refs.slice(0, 6).map((r) => <RefLink key={r.doc + r.page} r={r} />)}</span> : null;

export const Markdown = memo(function Markdown({ children, className = "" }: { children: string; className?: string }) {
  return (
    <div className={"md " + className}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
        a({ href, children }) {
          const m = href?.match(/^#ref\/([\w-]+)\/(\d+)$/);
          return m ? <RefLink r={{ doc: m[1], page: +m[2] }} /> : <a href={href} target="_blank" rel="noreferrer">{children}</a>;
        },
        img: () => null, // a model must not be able to load outside images
      }}>{children}</ReactMarkdown>
    </div>
  );
});
