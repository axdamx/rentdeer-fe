"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import FloatingWhatsapp from "@/components/floating-whatsapp";
import NavigationLoadingModal from "@/components/navigation-loading-modal";
import { makeQueryClient } from "@/lib/query-client";

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(makeQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <FloatingWhatsapp />
      <NavigationLoadingModal />
    </QueryClientProvider>
  );
}
