"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  PROVIDER_LABELS,
  PROVIDER_MODELS,
  type AiProviderId,
} from "@/lib/ai-providers";

type PublicAiKey = {
  provider: AiProviderId;
  providerName: string;
  model: string;
  lastFour: string;
} | null;

export function SettingsForms({
  store,
  aiKey,
  isDemo,
  signedIn,
}: {
  store: {
    name: string;
    currency: string;
    timezone: string;
    lowStockLimit: number;
  };
  aiKey: PublicAiKey;
  isDemo: boolean;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [storeMessage, setStoreMessage] = useState<string | null>(null);
  const [keyMessage, setKeyMessage] = useState<string | null>(null);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);
  const [provider, setProvider] = useState<AiProviderId>(aiKey?.provider ?? "openai");
  const models = useMemo(() => PROVIDER_MODELS[provider], [provider]);
  const [model, setModel] = useState(
    aiKey?.model ?? PROVIDER_MODELS[aiKey?.provider ?? "openai"][0],
  );
  const [preview, setPreview] = useState<{
    kind: string;
    rowCount: number;
    errors: Array<{ rowNumber: number; message: string }>;
  } | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingKind, setPendingKind] = useState<"products" | "orders">("products");

  async function saveStore(formData: FormData) {
    setStoreMessage(null);
    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: String(formData.get("name") ?? ""),
        currency: String(formData.get("currency") ?? ""),
        timezone: String(formData.get("timezone") ?? ""),
        lowStockLimit: Number(formData.get("lowStockLimit") ?? 0),
      }),
    });
    const data = (await response.json()) as { error?: string };
    setStoreMessage(response.ok ? "Store details saved." : data.error ?? "Could not save.");
    if (response.ok) {
      router.refresh();
    }
  }

  async function saveKey(formData: FormData) {
    setKeyMessage(null);
    const response = await fetch("/api/settings/ai-key", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        model,
        apiKey: String(formData.get("apiKey") ?? ""),
      }),
    });
    const data = (await response.json()) as { error?: string; aiKey?: PublicAiKey };
    setKeyMessage(
      response.ok
        ? `Key saved. Only the last four characters are shown: ${data.aiKey?.lastFour ?? ""}`
        : data.error ?? "Could not save the key.",
    );
    if (response.ok) {
      router.refresh();
    }
  }

  async function testKey() {
    setKeyMessage(null);
    const response = await fetch("/api/settings/ai-key/test", { method: "POST" });
    const data = (await response.json()) as { ok?: boolean; error?: string };
    setKeyMessage(data.ok ? "The key works." : data.error ?? "The key test failed.");
  }

  async function deleteKey() {
    setKeyMessage(null);
    const response = await fetch("/api/settings/ai-key", { method: "DELETE" });
    setKeyMessage(response.ok ? "The key was deleted." : "The key could not be deleted.");
    if (response.ok) {
      router.refresh();
    }
  }

  async function previewCsv(kind: "products" | "orders", file: File | null) {
    setCsvMessage(null);
    setPreview(null);
    if (!file) {
      setCsvMessage("Choose a CSV file first.");
      return;
    }
    const body = new FormData();
    body.set("kind", kind);
    body.set("file", file);
    const response = await fetch("/api/csv/import/preview", { method: "POST", body });
    const data = (await response.json()) as {
      error?: string;
      rowCount?: number;
      errors?: Array<{ rowNumber: number; message: string }>;
    };
    if (!response.ok) {
      setCsvMessage(data.error ?? "The CSV could not be read.");
      return;
    }
    setPendingFile(file);
    setPendingKind(kind);
    setPreview({
      kind,
      rowCount: data.rowCount ?? 0,
      errors: data.errors ?? [],
    });
  }

  async function confirmCsv() {
    if (!pendingFile) {
      return;
    }
    const body = new FormData();
    body.set("kind", pendingKind);
    body.set("file", pendingFile);
    const response = await fetch("/api/csv/import/confirm", { method: "POST", body });
    const data = (await response.json()) as { error?: string; imported?: number };
    setCsvMessage(
      response.ok
        ? `Imported ${data.imported ?? 0} rows.`
        : data.error ?? "Nothing was imported.",
    );
    if (response.ok) {
      setPreview(null);
      setPendingFile(null);
      router.refresh();
    }
  }

  async function downloadCsv(url: string, filename: string) {
    const response = await fetch(url);
    if (!response.ok) {
      setCsvMessage("The CSV file could not be downloaded.");
      return;
    }
    const blob = await response.blob();
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(href);
  }

  async function deleteAccount() {
    if (!window.confirm("Delete this account and its store? This cannot be undone.")) {
      return;
    }
    const response = await fetch("/api/account/delete", { method: "POST" });
    if (response.ok) {
      router.push("/");
      router.refresh();
      return;
    }
    setStoreMessage("The account could not be deleted.");
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
        <h2 className="text-lg font-semibold">Store details</h2>
        <form
          className="mt-4 grid gap-3 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void saveStore(new FormData(event.currentTarget));
          }}
        >
          <label className="grid gap-1 text-sm font-medium">
            Name
            <Input name="name" defaultValue={store.name} required />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Currency
            <Input name="currency" defaultValue={store.currency} maxLength={3} required />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Timezone
            <Input name="timezone" defaultValue={store.timezone} required />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Low-stock limit
            <Input
              name="lowStockLimit"
              type="number"
              min={0}
              defaultValue={store.lowStockLimit}
              required
            />
          </label>
          <div className="md:col-span-2">
            <Button type="submit" className="h-11 min-h-11 px-4">
              Save store details
            </Button>
          </div>
        </form>
        {storeMessage ? <p className="mt-3 text-sm">{storeMessage}</p> : null}
      </section>

      <section className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
        <h2 className="text-lg font-semibold">AI provider and key</h2>
        {isDemo ? (
          <p className="mt-2 text-sm text-secondary-text">
            The demo uses Cloudflare Workers AI. Create an account to add your own
            Gemini, OpenAI or Anthropic key.
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm text-secondary-text">
              {aiKey
                ? `${aiKey.providerName} · ${aiKey.model} · key ending in ${aiKey.lastFour}`
                : "No key saved yet. The assistant will ask for one and will never use the demo key."}
            </p>
            <form
              className="mt-4 grid gap-3 md:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                void saveKey(new FormData(event.currentTarget));
              }}
            >
              <label className="grid gap-1 text-sm font-medium">
                Provider
                <Select
                  value={provider}
                  onChange={(event) => {
                    const next = event.target.value as AiProviderId;
                    setProvider(next);
                    setModel(PROVIDER_MODELS[next][0] ?? "");
                  }}
                >
                  {Object.entries(PROVIDER_LABELS).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Model
                <Select
                  name="model"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                >
                  {models.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="grid gap-1 text-sm font-medium md:col-span-2">
                API key
                <Input name="apiKey" type="password" autoComplete="off" required />
              </label>
              <div className="flex flex-wrap gap-2 md:col-span-2">
                <Button type="submit" className="h-11 min-h-11 px-4">
                  Save key
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 min-h-11 px-4"
                  onClick={() => void testKey()}
                >
                  Test key
                </Button>
                {aiKey ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 min-h-11 px-4"
                    onClick={() => void deleteKey()}
                  >
                    Delete key
                  </Button>
                ) : null}
              </div>
            </form>
          </>
        )}
        {keyMessage ? <p className="mt-3 text-sm">{keyMessage}</p> : null}
      </section>

      <section
        id="csv-import"
        className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]"
      >
        <h2 className="text-lg font-semibold">CSV import and export</h2>
        <p className="mt-2 text-sm text-secondary-text">
          Files can be at most 2 MB and 2,000 rows. Preview first. If any row has
          an error, nothing is saved.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 min-h-11 px-4"
            onClick={() =>
              void downloadCsv("/api/csv/templates/products", "products-template.csv")
            }
          >
            Download products template
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 min-h-11 px-4"
            onClick={() =>
              void downloadCsv("/api/csv/templates/orders", "orders-template.csv")
            }
          >
            Download orders template
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 min-h-11 px-4"
            onClick={() => void downloadCsv("/api/csv/export/products", "products.csv")}
          >
            Export products
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 min-h-11 px-4"
            onClick={() => void downloadCsv("/api/csv/export/orders", "orders.csv")}
          >
            Export orders
          </Button>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {(["products", "orders"] as const).map((kind) => (
            <label key={kind} className="grid gap-2 text-sm font-medium">
              Import {kind}
              <Input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  void previewCsv(kind, file);
                }}
              />
            </label>
          ))}
        </div>
        {preview ? (
          <div className="mt-4 rounded-[10px] border border-border p-3">
            <p className="text-sm font-medium">
              Preview: {preview.rowCount} valid {preview.kind} row
              {preview.rowCount === 1 ? "" : "s"}
            </p>
            {preview.errors.length > 0 ? (
              <ul className="mt-2 space-y-1 text-sm text-danger">
                {preview.errors.map((error) => (
                  <li key={`${error.rowNumber}-${error.message}`}>
                    Row {error.rowNumber}: {error.message}
                  </li>
                ))}
              </ul>
            ) : (
              <Button
                type="button"
                className="mt-3 h-11 min-h-11 px-4"
                onClick={() => void confirmCsv()}
              >
                Save imported {preview.kind}
              </Button>
            )}
          </div>
        ) : null}
        {csvMessage ? <p className="mt-3 text-sm">{csvMessage}</p> : null}
      </section>

      {signedIn ? (
        <section className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
          <h2 className="text-lg font-semibold">Delete account</h2>
          <p className="mt-2 text-sm text-secondary-text">
            This deletes the account and its store data.
          </p>
          <Button
            type="button"
            variant="destructive"
            className="mt-4 h-11 min-h-11 px-4"
            onClick={() => void deleteAccount()}
          >
            Delete account
          </Button>
        </section>
      ) : null}
    </div>
  );
}
