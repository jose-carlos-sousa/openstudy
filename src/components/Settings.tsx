import { Banner, Button, Dialog, Tabs } from "@cloudflare/kumo";
import { XIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { backup, restore } from "../lib/db.ts";
import { saveSettings, useSettings } from "../lib/settings.ts";
import { Connect } from "./Connect.tsx";

export function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings(), file = useRef<HTMLInputElement>(null), [msg, setMsg] = useState<{ bad?: boolean; text: string }>(), [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { const u = URL.createObjectURL(await backup()), a = document.createElement("a"); a.href = u; a.download = `openstudy-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60_000); setMsg({ text: "Backup downloaded." }); }
    catch { setMsg({ bad: true, text: "The backup could not be made." }); }
    setBusy(false);
  };
  const load = async (f?: File) => { if (!f) return; setBusy(true); try { await restore(f); setMsg({ text: "Backup restored." }); } catch (e) { setMsg({ bad: true, text: (e as Error).message }); } setBusy(false); };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog size="lg" className="max-h-[88dvh] overflow-y-auto p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between"><Dialog.Title className="text-xl font-semibold">Settings</Dialog.Title><Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" icon={XIcon} aria-label="Close" />} /></div>
        <h3 className="mb-3 font-semibold">AI</h3>
        <Connect />
        <h3 className="mt-8 mb-3 font-semibold">Theme</h3>
        <Tabs variant="segmented" value={s.theme} onValueChange={(v) => saveSettings({ theme: v as typeof s.theme })} tabs={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
        <h3 className="mt-8 mb-1 font-semibold">Your data</h3>
        <p className="mb-3 text-kumo-subtle">Slides, notes and results are saved in this browser only. Make a backup to keep them safe or move them to another computer. API keys are not included.</p>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" loading={busy} onClick={save}>Download backup</Button><Button variant="secondary" disabled={busy} onClick={() => file.current?.click()}>Restore backup</Button></div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
        {msg && <Banner className="mt-3" variant={msg.bad ? "error" : "default"} title={msg.text} />}
      </Dialog>
    </Dialog.Root>
  );
}
