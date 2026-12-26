"use client";

import { PageError } from "@/components/app/page-error";

export default function SettingsError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <PageError title="Settings could not be loaded" retry={retry} />;
}
