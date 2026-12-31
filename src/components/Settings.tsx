import { tx } from "../lib/i18n.ts";
import { Button, Dialog, Select, Tabs } from "@cloudflare/kumo";
import { XIcon } from "@phosphor-icons/react";
import { api, useData } from "../lib/db.ts";
import { saveSettings, useSettings } from "../lib/settings.ts";
import { Connect } from "./Connect.tsx";

export function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings(), status = useData(() => api<{ data: string }>("status"), []);
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog size="lg" className="max-h-[88dvh] overflow-y-auto p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between"><Dialog.Title className="text-xl font-semibold">{tx("Settings")}</Dialog.Title><Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" icon={XIcon} aria-label={tx("Close")} />} /></div>
        <h3 className="mb-3 font-semibold">{tx("AI model")}</h3>
        <Connect />
        <h3 className="mt-8 mb-3 font-semibold">{tx("Language")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select className="w-full" label={tx("App")} value={s.lang} onValueChange={(v) => saveSettings({ lang: v as typeof s.lang })} items={{ en: "English", pt: "Português" }} />
          <Select className="w-full" label={tx("Study material")} value={s.material} onValueChange={(v) => saveSettings({ material: v as typeof s.material })} items={{ slides: tx("Same as slides"), en: "English", pt: "Português" }} />
        </div>
        <p className="mt-1.5 text-sm text-kumo-subtle">{tx("New notes, flashcards, questions and exams use this. What is already written stays as it is.")}</p>
        <h3 className="mt-8 mb-3 font-semibold">{tx("Theme")}</h3>
        <Tabs variant="segmented" value={s.theme} onValueChange={(v) => saveSettings({ theme: v as typeof s.theme })} tabs={[{ value: "system", label: tx("System") }, { value: "light", label: tx("Light") }, { value: "dark", label: tx("Dark") }]} />
        <h3 className="mt-8 mb-3 font-semibold">{tx("Text size")}</h3>
        <Tabs variant="segmented" value={s.size} onValueChange={(v) => saveSettings({ size: v as typeof s.size })} tabs={[{ value: "small", label: tx("Small") }, { value: "medium", label: tx("Medium") }, { value: "large", label: tx("Large") }, { value: "huge", label: tx("Extra large") }]} />
        <h3 className="mt-8 mb-1 font-semibold">{tx("Your data")}</h3>
        <p className="text-kumo-subtle">{tx("Slides, notes and results are saved on this computer. To back them up, copy this folder:")}</p>
        <p className="mt-1 font-mono text-sm [overflow-wrap:anywhere]">{status?.data}</p>
      </Dialog>
    </Dialog.Root>
  );
}
