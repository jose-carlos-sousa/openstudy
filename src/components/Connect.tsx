import { Badge, Button, Combobox, Loader, Select, SensitiveInput } from "@cloudflare/kumo";
import { useState } from "react";
import { PROVIDERS, type ProviderId } from "../../worker/providers.ts";
import { complete } from "../lib/llm.ts";
import { type Choosable, providerIds, useModels } from "../lib/models.ts";
import { saveSettings, useSettings } from "../lib/settings.ts";

const price = (m: Choosable) => (m.price[0] + m.price[1] === 0 ? "Free" : `$${+m.price[0].toFixed(2)} in, $${+m.price[1].toFixed(2)} out`);
const keyOf = (m: Choosable) => `${m.via}/${m.provider}/${m.id}`;

export function ModelPicker({ size = "base", className = "w-full" }: { size?: "sm" | "base"; className?: string }) {
  const { list, model } = useModels();
  if (!list) return <Loader size="sm" />;
  if (!model) return null;
  const items = list.map((m) => ({ value: keyOf(m), label: m.name, m, search: `${m.name} ${m.providerName}` })), value = items.find((i) => i.m === model)!;
  return (
    <Combobox size={size} items={items} value={value} isItemEqualToValue={(a: any, b: any) => a?.value === b?.value} itemToStringLabel={(i: any) => i.search}
      onValueChange={(v: any) => v && saveSettings({ model: { via: v.m.via, provider: v.m.provider, id: v.m.id } })}>
      <Combobox.TriggerValue className={className} aria-label="AI model">{() => <span className="truncate">{model.name}</span>}</Combobox.TriggerValue>
      <Combobox.Content className="w-96 max-w-[92vw]">
        <Combobox.Input placeholder="Search models" />
        <Combobox.Empty>No model matches that.</Combobox.Empty>
        <Combobox.List>
          {(i: (typeof items)[number]) => (
            <Combobox.Item key={i.value} value={i}>
              <span className="flex w-full items-start justify-between gap-3">
                <span className="min-w-0"><span className="block truncate">{i.m.name}</span><span className="block text-xs text-kumo-subtle">{i.m.providerName}. {price(i.m)}</span></span>
                {!i.m.images && <Badge variant="outline">Text only</Badge>}
              </span>
            </Combobox.Item>
          )}
        </Combobox.List>
      </Combobox.Content>
    </Combobox>
  );
}

/** Add keys and choose a model. */
export function Connect() {
  const s = useSettings(), { list, model } = useModels();
  const [p, setP] = useState<ProviderId>("opencode-go"), [key, setKey] = useState(""), [test, setTest] = useState<{ busy?: boolean; ok?: boolean; text?: string }>({});
  const local = list?.some((m) => m.via === "local"), added = providerIds.filter((i) => s.keys[i]);
  const check = async () => { setTest({ busy: true }); try { await complete([{ role: "user", content: "Reply with the word OK." }]); setTest({ ok: true, text: "It works." }); } catch (e) { setTest({ text: (e as Error).message }); } };
  return (
    <div className="flex flex-col gap-6">
      {local && <p className="text-kumo-subtle">Using the OpenCode login on this computer, so you don't need a key. You can still add one.</p>}
      {model && (
        <div className="flex flex-col gap-1.5">
          <span className="font-medium">Model</span>
          <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><ModelPicker /></div><Button variant="secondary" loading={test.busy} onClick={check}>Test</Button></div>
          <p className="text-sm text-kumo-subtle" aria-live="polite">{test.text ? <span className={test.ok ? "text-kumo-success" : "text-kumo-danger"}>{test.text}</span> : model.images ? "Can read slide images. Prices are in US dollars per million tokens." : "Reads text only, so it cannot see diagrams or your drawings."}</p>
        </div>
      )}
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const k = key.trim(); if (k) { saveSettings({ keys: { ...s.keys, [p]: k }, model: local ? s.model : undefined }); setKey(""); setTest({}); } }}>
        <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
          <Select label="Provider" hideLabel={false} value={p} onValueChange={(v) => v && setP(v as ProviderId)} items={Object.fromEntries(providerIds.map((i) => [i, PROVIDERS[i].name]))} />
          <SensitiveInput label="API key" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
          <Button type="submit" variant={model ? "secondary" : "primary"} disabled={!key.trim()}>Add key</Button>
        </div>
        <p className="text-sm text-kumo-subtle"><a className="text-kumo-link underline" href={PROVIDERS[p].keys} target="_blank" rel="noreferrer">Get a {PROVIDERS[p].name} key</a>. Keys stay in this browser. They pass through this app's server to reach the provider and are not stored there.</p>
      </form>
      {added.length > 0 && (
        <ul className="divide-y divide-kumo-hairline border-y border-kumo-hairline">
          {added.map((i) => <li key={i} className="flex items-center justify-between py-2"><span>{PROVIDERS[i].name}</span><Button size="sm" variant="ghost" onClick={() => { const { [i]: _, ...keys } = s.keys; saveSettings({ keys }); }}>Remove key</Button></li>)}
        </ul>
      )}
    </div>
  );
}
