import { tx } from "./lib/i18n.ts";
import { Button, Loader, Tabs } from "@cloudflare/kumo";
import { ChatCircleIcon, GearSixIcon } from "@phosphor-icons/react";
import { createContext, lazy, Suspense, useContext, useEffect, useState } from "react";
import { Link, Route, Switch, useLocation, useParams } from "wouter";
import { Chat } from "./components/Chat.tsx";
import { Settings } from "./components/Settings.tsx";
import { Page, Title, useStored } from "./components/ui.tsx";
import { getCards, getCourse, getDocs, getQuestions, useData } from "./lib/db.ts";
import { useSettings } from "./lib/settings.ts";
import type { Course, Doc, Flashcard, Question } from "./lib/types.ts";
import { Cards } from "./pages/Cards.tsx";
import { Exams, ExamView } from "./pages/Exam.tsx";
import { Home, NewCourse } from "./pages/Home.tsx";
import { Notes } from "./pages/Notes.tsx";
import { Overview } from "./pages/Overview.tsx";
import { Quiz } from "./pages/Quiz.tsx";
const Slides = lazy(() => import("./pages/Slides.tsx"));

const Ctx = createContext<{ course: Course; docs: Doc[]; questions: Question[]; cards: Flashcard[]; openSettings: () => void } | null>(null);
export const useCourse = () => useContext(Ctx)!;

export function App() {
  useSettings(); // redraws everything when the language changes
  const [settings, setSettings] = useState(false), open = () => setSettings(true);
  return (
    <>
      <Switch>
        <Route path="/"><Bar openSettings={open} /><Home /></Route>
        <Route path="/new"><Bar openSettings={open} /><NewCourse /></Route>
        <Route path="/c/:id/*?"><CourseShell openSettings={open} /></Route>
        <Route><Bar openSettings={open} /><Page><Title>{tx("There is nothing here")}</Title><p className="mt-2"><Link href="/" className="text-kumo-link underline">{tx("Go to your courses")}</Link></p></Page></Route>
      </Switch>
      <Settings open={settings} onClose={() => setSettings(false)} />
    </>
  );
}

function Bar({ children, openSettings, end }: { children?: React.ReactNode; openSettings: () => void; end?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex min-h-13 flex-wrap items-center gap-x-5 border-b border-kumo-hairline bg-kumo-canvas px-4 sm:px-5">
      <Link href="/" className="rounded py-3 font-semibold tracking-[-0.01em] focus-visible:outline-2 focus-visible:outline-kumo-brand">OpenStudy</Link>
      <div className="order-last min-w-0 overflow-x-auto max-md:w-full md:order-none md:flex-1">{children}</div>
      <div className="ml-auto flex items-center gap-1 py-2">{end}<Button variant="ghost" shape="square" icon={GearSixIcon} aria-label={tx("Settings")} onClick={openSettings} /></div>
    </header>
  );
}

function CourseShell({ openSettings }: { openSettings: () => void }) {
  const { id } = useParams<{ id: string }>(), [path, go] = useLocation(), tab = path.split("/")[3] || "overview";
  const data = useData(async () => { const course = await getCourse(id); return course && { course, docs: await getDocs(id), questions: await getQuestions(id), cards: await getCards(id) }; }, [id]);
  const [chat, setChat] = useStored("openstudy-chat", { open: false, width: 380 });
  useEffect(() => { document.title = data ? `${data.course.name} | OpenStudy` : "OpenStudy"; return () => { document.title = "OpenStudy"; }; }, [data]);
  useEffect(() => { if (tab !== "slides") scrollTo(0, 0); }, [path]);
  if (data === undefined) return <><Bar openSettings={openSettings} /><Page><Loader /></Page></>;
  if (!data) return <><Bar openSettings={openSettings} /><Page><Title>{tx("This course does not exist")}</Title><p className="mt-2 text-kumo-subtle">{tx("It may have been deleted.")}</p></Page></>;
  return (
    <Ctx.Provider value={{ ...data, openSettings }}>
      <div style={{ paddingRight: chat.open ? `min(${chat.width}px, 100vw - 360px)` : 0 }} className="max-lg:!pr-0">
        <Bar openSettings={openSettings} end={<Button variant="ghost" icon={ChatCircleIcon} aria-expanded={chat.open} onClick={() => setChat({ ...chat, open: !chat.open })}>{tx("Ask AI")}</Button>}>
          <Tabs variant="underline" value={tab} onValueChange={(v) => go(`/c/${id}${v === "overview" ? "" : "/" + v}`)} listClassName="border-0" tabs={[["overview", tx("Overview")], ["slides", tx("Slides")], ["notes", tx("Notes")], ["cards", tx("Flashcards")], ["quiz", tx("Quiz")], ["exam", tx("Exam")]].map(([value, label]) => ({ value, label }))} />
        </Bar>
        <Suspense fallback={<Page><Loader /></Page>}>
          <Switch>
            <Route path="/c/:id"><Overview /></Route>
            <Route path="/c/:id/slides/:doc?/:page?"><Slides /></Route>
            <Route path="/c/:id/notes/:topic?"><Notes /></Route>
            <Route path="/c/:id/cards"><Cards /></Route>
            <Route path="/c/:id/quiz"><Quiz /></Route>
            <Route path="/c/:id/exam"><Exams /></Route>
            <Route path="/c/:id/exam/:exam"><ExamView /></Route>
          </Switch>
        </Suspense>
      </div>
      {chat.open && <Chat key={id} course={id} width={chat.width} setWidth={(width) => setChat({ ...chat, width })} close={() => setChat({ ...chat, open: false })} />}
    </Ctx.Provider>
  );
}
