"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import type { SiteSettingsInput } from "@/lib/listing-schema";

export function useSiteSettings() {
  const query = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => apiRequest<{ data: SiteSettingsInput }>("/api/settings"),
    staleTime: 5 * 60_000,
    retry: false,
  });
  return { settings: query.data?.data, contactPending: query.isPending };
}
