"use client";

import { PageError } from "@/components/app/page-error";

export default function ProductsError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <PageError title="Products could not be loaded" retry={retry} />;
}
