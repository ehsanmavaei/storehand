"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    id: "ask",
    title: "Ask",
    body: "Which jackets are almost sold out?",
  },
  {
    id: "check",
    title: "Check",
    body: "StoreHand shows the matching jackets, with stock from the store.",
  },
  {
    id: "approve",
    title: "Approve",
    body: "A discount stays a preview until you press Approve.",
  },
] as const;

export function JourneyExample() {
  const [step, setStep] = useState(0);
  const current = STEPS[step] ?? STEPS[0];

  return (
    <section
      aria-labelledby="example-heading"
      className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-soft)]"
    >
      <h2 id="example-heading" className="text-lg font-semibold">
        Try the three steps
      </h2>
      <p className="mt-2 text-sm text-secondary-text">
        This example does not change a store. The demo uses real sample data.
      </p>
      <ol className="mt-4 flex flex-wrap gap-2">
        {STEPS.map((item, index) => (
          <li key={item.id}>
            <Button
              type="button"
              variant={index === step ? "default" : "outline"}
              className="h-11 min-h-11 px-4"
              aria-current={index === step ? "step" : undefined}
              onClick={() => setStep(index)}
            >
              {item.title}
            </Button>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-base">{current.body}</p>
    </section>
  );
}
