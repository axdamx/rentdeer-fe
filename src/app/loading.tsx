"use client";

import { useNavigationPending } from "@/lib/use-navigation-router";

export default function Loading() {
  useNavigationPending(true);

  return (
    <main className="navigation-loading-page" aria-busy="true">
      <span className="sr-only">Loading page…</span>
    </main>
  );
}
