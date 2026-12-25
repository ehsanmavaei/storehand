"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/money";
import { ProposalCard, type PublicProposal } from "./proposal-card";

type ToolOutput = {
  kind?: string;
  currency?: string;
  shortened?: boolean;
  note?: string;
  rows?: unknown[];
  found?: boolean;
  product?: {
    name: string;
    category: string;
    status: string;
    variants: Array<{
      sku: string;
      title: string;
      priceMinor: number;
      salePriceMinor: number;
      stock: number;
    }>;
  };
  recentSales?: { units: number; revenueMinor: number };
  orderCount?: number;
  revenueMinor?: number;
  averageOrderMinor?: number;
  threshold?: number;
};

function asOutput(value: unknown): ToolOutput | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  return value as ToolOutput;
}

function ShortenedNote({ output }: { output: ToolOutput }) {
  if (!output.shortened) {
    return null;
  }
  return (
    <p className="mt-2 text-sm text-secondary-text">
      {output.note ?? "This list was shortened."}
    </p>
  );
}

function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: Array<Array<string | number>>;
}) {
  return (
    <div className="mt-3 overflow-x-auto rounded-[10px] border border-border">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-muted text-secondary-text">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-border">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RankedChart({
  rows,
  dataKey,
}: {
  rows: Array<{ productName: string; units: number; revenueMinor: number }>;
  dataKey: "units" | "revenueMinor";
}) {
  if (rows.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows.slice(0, 8)}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="productName" hide />
          <YAxis allowDecimals={false} width={40} />
          <Tooltip />
          <Bar dataKey={dataKey} fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ToolResultView({ output }: { output: unknown }) {
  const data = asOutput(output);
  if (!data?.kind) {
    return null;
  }

  const currency = data.currency ?? "USD";

  if (data.kind === "lowStock") {
    const rows = (data.rows ?? []) as Array<{
      productName: string;
      sku: string;
      title: string;
      stock: number;
    }>;
    return (
      <div>
        <p className="text-sm font-medium">Low stock</p>
        {rows.length === 0 ? (
          <p className="mt-2 text-sm text-secondary-text">No low-stock variants.</p>
        ) : (
          <Table
            headers={["Product", "Variant", "SKU", "Stock"]}
            rows={rows.map((row) => [row.productName, row.title, row.sku, row.stock])}
          />
        )}
        <ShortenedNote output={data} />
      </div>
    );
  }

  if (data.kind === "products") {
    const rows = (data.rows ?? []) as Array<{
      name: string;
      category: string;
      status: string;
      variants: Array<{ stock: number; salePriceMinor: number }>;
    }>;
    return (
      <div>
        <p className="text-sm font-medium">Products</p>
        <Table
          headers={["Product", "Category", "Status", "Stock", "Sale price"]}
          rows={rows.map((row) => [
            row.name,
            row.category,
            row.status,
            row.variants.reduce((sum, variant) => sum + variant.stock, 0),
            formatMoney(
              Math.min(...row.variants.map((variant) => variant.salePriceMinor), 0),
              currency,
            ),
          ])}
        />
        <ShortenedNote output={data} />
      </div>
    );
  }

  if (data.kind === "product") {
    if (!data.found || !data.product) {
      return <p className="text-sm text-secondary-text">That product was not found.</p>;
    }
    return (
      <div>
        <p className="text-sm font-medium">{data.product.name}</p>
        <Table
          headers={["Variant", "SKU", "Price", "Sale price", "Stock"]}
          rows={data.product.variants.map((variant) => [
            variant.title,
            variant.sku,
            formatMoney(variant.priceMinor, currency),
            formatMoney(variant.salePriceMinor, currency),
            variant.stock,
          ])}
        />
        {data.recentSales ? (
          <p className="mt-2 text-sm text-secondary-text">
            Last 30 days: {data.recentSales.units} units,{" "}
            {formatMoney(data.recentSales.revenueMinor, currency)}
          </p>
        ) : null}
      </div>
    );
  }

  if (data.kind === "salesSummary") {
    return (
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-[10px] border border-border p-3">
          <p className="text-sm text-secondary-text">Orders</p>
          <p className="text-lg font-semibold">{data.orderCount ?? 0}</p>
        </div>
        <div className="rounded-[10px] border border-border p-3">
          <p className="text-sm text-secondary-text">Revenue</p>
          <p className="text-lg font-semibold">
            {formatMoney(data.revenueMinor ?? 0, currency)}
          </p>
        </div>
        <div className="rounded-[10px] border border-border p-3">
          <p className="text-sm text-secondary-text">Average order</p>
          <p className="text-lg font-semibold">
            {formatMoney(data.averageOrderMinor ?? 0, currency)}
          </p>
        </div>
      </div>
    );
  }

  if (data.kind === "topProducts" || data.kind === "slowProducts") {
    const rows = (data.rows ?? []) as Array<{
      productName: string;
      units: number;
      revenueMinor: number;
    }>;
    return (
      <div>
        <p className="text-sm font-medium">
          {data.kind === "topProducts" ? "Best sellers" : "Slow products"}
        </p>
        <Table
          headers={["Product", "Units", "Revenue"]}
          rows={rows.map((row) => [
            row.productName,
            row.units,
            formatMoney(row.revenueMinor, currency),
          ])}
        />
        <RankedChart
          rows={rows}
          dataKey={data.kind === "topProducts" ? "units" : "units"}
        />
        <ShortenedNote output={data} />
      </div>
    );
  }

  if (data.kind === "orders") {
    const rows = (data.rows ?? []) as Array<{
      number: string;
      customerName: string;
      status: string;
      totalMinor: number;
    }>;
    return (
      <div>
        <p className="text-sm font-medium">Orders</p>
        <Table
          headers={["Order", "Customer", "Status", "Total"]}
          rows={rows.map((row) => [
            row.number,
            row.customerName,
            row.status,
            formatMoney(row.totalMinor, currency),
          ])}
        />
        <ShortenedNote output={data} />
      </div>
    );
  }

  if (data.kind === "proposal") {
    const proposal = (data as { proposal?: PublicProposal }).proposal;
    if (!proposal) {
      return null;
    }
    return <ProposalCard proposal={proposal} />;
  }

  if (data.kind === "proposalError") {
    return (
      <p className="text-sm text-danger">
        {(data as { message?: string }).message ??
          "The change could not be prepared."}
      </p>
    );
  }

  if (data.kind === "recentChanges") {
    const rows = (data.rows ?? []) as Array<{ summary: string; action: string }>;
    return (
      <div>
        <p className="text-sm font-medium">Recent changes</p>
        {rows.length === 0 ? (
          <p className="mt-2 text-sm text-secondary-text">No approved changes yet.</p>
        ) : (
          <Table
            headers={["Action", "Summary"]}
            rows={rows.map((row) => [row.action, row.summary])}
          />
        )}
      </div>
    );
  }

  return null;
}
