"use client";

import { PageError } from "@/components/app/page-error";

export default function ApprovalsError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <PageError title="Approvals could not be loaded" retry={retry} />;
}
