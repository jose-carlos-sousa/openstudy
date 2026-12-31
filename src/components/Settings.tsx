import { Button, Dialog, Tabs } from "@cloudflare/kumo";
import { XIcon } from "@phosphor-icons/react";
import { api, useData } from "../lib/db.ts";
import { saveSettings, useSettings } from "../lib/settings.ts";
import { Connect } from "./Connect.tsx";

export function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings(), status = useData(() => api<{ data: string }>("status"), []);
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog size="lg" className="max-h-[88dvh] overflow-y-auto p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between"><Dialog.Title className="text-xl font-semibold">Settings</Dialog.Title><Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" icon={XIcon} aria-label="Close" />} /></div>
        <h3 className="mb-3 font-semibold">AI model</h3>
        <Connect />
        <h3 className="mt-8 mb-3 font-semibold">Theme</h3>
        <Tabs variant="segmented" value={s.theme} onValueChange={(v) => saveSettings({ theme: v as typeof s.theme })} tabs={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
        <h3 className="mt-8 mb-3 font-semibold">Text size</h3>
        <Tabs variant="segmented" value={s.size} onValueChange={(v) => saveSettings({ size: v as typeof s.size })} tabs={[{ value: "small", label: "Small" }, { value: "medium", label: "Medium" }, { value: "large", label: "Large" }, { value: "huge", label: "Extra large" }]} />
        <h3 className="mt-8 mb-1 font-semibold">Your data</h3>
        <p className="text-kumo-subtle">Slides, notes and results are saved on this computer. To back them up, copy this folder:</p>
        <p className="mt-1 font-mono text-sm [overflow-wrap:anywhere]">{status?.data}</p>
      </Dialog>
    </Dialog.Root>
  );
}
