"use client";

import { PageError } from "@/components/app/page-error";

export default function OrdersError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <PageError title="Orders could not be loaded" retry={retry} />;
}
