"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { useNavigationPending } from "@/lib/use-navigation-router";

function PendingNavigation() {
  const { pending } = useLinkStatus();
  useNavigationPending(pending);
  return null;
}

// Let Next.js handle prefetching, modified clicks, downloads and external URLs.
export default function Link({
  children,
  ...props
}: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <PendingNavigation />
    </NextLink>
  );
}
