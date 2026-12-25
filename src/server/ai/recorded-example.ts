import type { UIMessage } from "ai";

export const RECORDED_EXAMPLE_LABEL =
  "Recorded example. Live demo answers are paused because today's demo limit was reached. Products and orders still work.";

export const recordedExampleMessages: UIMessage[] = [
  {
    id: "recorded-user-1",
    role: "user",
    parts: [{ type: "text", text: "Which products are almost sold out?" }],
  },
  {
    id: "recorded-assistant-1",
    role: "assistant",
    parts: [
      {
        type: "text",
        text: "These variants are at or below the low-stock limit. This is a recorded example, not a live answer.",
      },
      {
        type: "tool-getLowStock",
        toolCallId: "recorded-low-stock",
        state: "output-available",
        input: {},
        output: {
          kind: "lowStock",
          threshold: 5,
          shortened: false,
          rows: [
            {
              productId: "recorded-product-1",
              productName: "Harbour Wool Jacket",
              variantId: "recorded-variant-1",
              sku: "HARBOUR-NAV-M",
              title: "Navy / M",
              stock: 2,
            },
            {
              productId: "recorded-product-2",
              productName: "Cedar Beanie",
              variantId: "recorded-variant-2",
              sku: "CEDARBEA-FOR-OS",
              title: "Forest / OS",
              stock: 1,
            },
          ],
        },
      },
    ],
  },
];
