"use client";

import { PageError } from "@/components/app/page-error";

export default function ActivityError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <PageError title="Activity could not be loaded" retry={retry} />;
}
