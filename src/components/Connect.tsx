import { num, tx, txServer } from "../lib/i18n.ts";
import { Badge, Button, ClipboardText, Combobox, Loader } from "@cloudflare/kumo";
import { useState } from "react";
import type { Model } from "../../shared/api.ts";
import { complete } from "../lib/llm.ts";
import { loadModels, useModels } from "../lib/models.ts";
import { saveSettings } from "../lib/settings.ts";

const price = (m: Model) => (m.price[0] + m.price[1] === 0 ? "" : tx(". ${a} in, ${b} out", { a: num(m.price[0]), b: num(m.price[1]) }));

export function ModelPicker({ size = "base", className = "w-full" }: { size?: "sm" | "base"; className?: string }) {
  const { list, model } = useModels();
  if (!list) return <Loader size="sm" />;
  if (!model) return null;
  const items = list.map((m) => ({ value: `${m.provider}/${m.id}`, m, search: `${m.name} ${m.providerName}` })), value = items.find((i) => i.m === model)!;
  return (
    <Combobox size={size} items={items} value={value} isItemEqualToValue={(a: any, b: any) => a?.value === b?.value} itemToStringLabel={(i: any) => i.search} onValueChange={(v: any) => v && saveSettings({ model: { provider: v.m.provider, id: v.m.id } })}>
      <Combobox.TriggerValue className={className} aria-label={tx("AI model")}>{() => <span className="truncate">{model.name}</span>}</Combobox.TriggerValue>
      <Combobox.Content align="start" className="w-96 max-w-[92vw]">
        <Combobox.Input placeholder={tx("Search models")} />
        <Combobox.Empty>{tx("No model matches that.")}</Combobox.Empty>
        <Combobox.List>
          {(i: (typeof items)[number]) => (
            <Combobox.Item key={i.value} value={i}>
              <span className="flex w-full items-start justify-between gap-3">
                <span className="min-w-0"><span className="block truncate">{i.m.name}</span><span className="block text-xs text-kumo-subtle">{tx(i.m.providerName)}{price(i.m)}</span></span>
                {!i.m.images && <Badge variant="outline">{tx("Text only")}</Badge>}
              </span>
            </Combobox.Item>
          )}
        </Combobox.List>
      </Combobox.Content>
    </Combobox>
  );
}

/** Shown wherever someone is about to rely on a free model. */
export function LimitNote({ className = "" }: { className?: string }) {
  const { model } = useModels();
  return model?.limited ? <p className={"text-sm text-kumo-warning " + className}>{tx("This is a free model. It stops working for a while once its small limit is reached, and a whole course may be too much for it. For regular use, connect a provider in Settings.")}</p> : null;
}

export function Connect() {
  const { list, model, error } = useModels(), [test, setTest] = useState<{ busy?: boolean; ok?: boolean; text?: string }>({}), names = [...new Set(list?.map((m) => m.providerName))];
  const check = async () => { setTest({ busy: true }); try { await complete([{ role: "user", content: "Reply with the word OK." }]); setTest({ ok: true, text: tx("It works.") }); } catch (e) { setTest({ text: txServer((e as Error).message) }); } };
  if (!list) return <Loader />;
  return (
    <div className="flex flex-col gap-5">
      {model && <div>
        <LimitNote className="mb-2" />
        <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><ModelPicker /></div><Button variant="secondary" loading={test.busy} onClick={check}>{tx("Test")}</Button></div>
        <p className="mt-1.5 text-sm text-kumo-subtle" aria-live="polite">{test.text ? <span className={test.ok ? "text-kumo-success" : "text-kumo-danger"}>{test.text}</span> : model.images ? tx("Can see slide images. Prices are in US dollars per million tokens.") : tx("Reads text only, so it cannot see diagrams or your drawings.")}</p>
      </div>}
      <div className="flex flex-col gap-2">
        <p className={error ? "text-kumo-danger" : "text-kumo-subtle"}>{error ? txServer(error) : (names.length ? tx("Connected: {names}.", { names: names.map((n) => tx(n)).join("; ") }) : tx("OpenCode has no provider connected yet."))}</p>
        <p className="text-kumo-subtle">{tx("OpenStudy uses the logins saved in OpenCode on this computer, so usage counts towards your own plans.")}</p>
        <p className="text-kumo-subtle">{tx("To add another provider or subscription, run this in a terminal, then check again.")}</p>
        <div className="flex flex-wrap items-center gap-2"><ClipboardText text="opencode auth login" /><Button variant="secondary" onClick={() => { setTest({}); void loadModels(true); }}>{tx("Check again")}</Button></div>
      </div>
    </div>
  );
}
