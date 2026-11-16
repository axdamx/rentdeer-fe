"use client";

import { LoaderCircle } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getNavigationLoadingServerSnapshot,
  getNavigationLoadingSnapshot,
  subscribeToNavigationLoading,
} from "@/lib/navigation-loading";

export default function NavigationLoadingModal() {
  const pending = useSyncExternalStore(
    subscribeToNavigationLoading,
    getNavigationLoadingSnapshot,
    getNavigationLoadingServerSnapshot,
  );

  return (
    <Dialog open={pending} onOpenChange={() => undefined}>
      <DialogContent
        className="navigation-loading-dialog"
        showCloseButton={false}
        finalFocus={false}
      >
        <LoaderCircle
          className="navigation-loading-spinner"
          aria-hidden="true"
        />
        <DialogHeader aria-live="polite" aria-atomic="true">
          <DialogTitle>Loading your next page</DialogTitle>
          <DialogDescription>
            Just a moment, we’re getting it ready.
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
