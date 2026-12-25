"use client";

import { PageError } from "@/components/app/page-error";

export default function AppError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <PageError title="The sample store could not be loaded" retry={retry} />;
}
