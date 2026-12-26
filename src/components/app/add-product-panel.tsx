"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { currencyDecimalPlaces } from "@/lib/money";

export function AddProductPanel({
  currency,
  closeHref,
}: {
  currency: string;
  closeHref: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const decimals = currencyDecimalPlaces(currency);
  const priceStep = decimals === 0 ? "1" : `0.${"0".repeat(decimals - 1)}1`;

  async function save(formData: FormData) {
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(formData.get("name") ?? ""),
          category: String(formData.get("category") ?? ""),
          status: String(formData.get("status") ?? ""),
          description: String(formData.get("description") ?? ""),
          sku: String(formData.get("sku") ?? ""),
          variantTitle: String(formData.get("variantTitle") ?? ""),
          price: Number(formData.get("price")),
          stock: Number(formData.get("stock")),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        productId?: string;
      };
      if (!response.ok || !data.productId) {
        setError(data.error ?? "The product could not be saved.");
        return;
      }
      router.push(`/app/products?product=${data.productId}`);
      router.refresh();
    } catch {
      setError("The product could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside
      aria-labelledby="add-product-title"
      className="fixed inset-0 z-30 overflow-y-auto bg-background p-4 pb-8 lg:static lg:z-0 lg:w-[360px] lg:shrink-0 lg:overflow-visible lg:rounded-[10px] lg:border lg:border-border lg:bg-surface lg:p-5 lg:shadow-[var(--shadow-soft)]"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="add-product-title" className="text-xl font-semibold">
            Add product
          </h2>
          <p className="mt-1 text-sm text-secondary-text">
            Create one product and its first variant.
          </p>
        </div>
        <Link
          href={closeHref}
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-3 text-sm font-medium"
        >
          Close
        </Link>
      </div>

      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(new FormData(event.currentTarget));
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          Name
          <Input name="name" required maxLength={120} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Category
          <Input name="category" required maxLength={80} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <Select name="status" defaultValue="draft">
            <option value="draft">Draft</option>
            <option value="active">Active</option>
          </Select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Description
          <textarea
            name="description"
            maxLength={2000}
            rows={3}
            className="min-h-11 w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-base text-foreground shadow-[var(--shadow-soft)] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          SKU
          <Input name="sku" required maxLength={80} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Variant title
          <Input name="variantTitle" required maxLength={80} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Price ({currency})
          <Input
            name="price"
            type="number"
            inputMode="decimal"
            min={0}
            step={priceStep}
            required
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Stock
          <Input name="stock" type="number" inputMode="numeric" min={0} step={1} required />
        </label>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="h-11 min-h-11 px-4" disabled={saving}>
          {saving ? "Saving…" : "Save product"}
        </Button>
      </form>
    </aside>
  );
}
