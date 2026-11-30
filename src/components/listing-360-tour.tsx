"use client";

import { Expand, Move3d, X } from "lucide-react";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import { type ReactNode, useCallback, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Listing360TourProps = {
  contactAction?: ReactNode;
  isDemo?: boolean;
  source: string;
  title: string;
};

const SphereVideoViewer = dynamic(() => import("./sphere-video-viewer"), {
  ssr: false,
  loading: () => (
    <output className="tour-viewer-loading">
      <span />
      Preparing your 360° tour…
    </output>
  ),
});

export default function Listing360Tour({
  contactAction,
  isDemo = false,
  source,
  title,
}: Listing360TourProps) {
  const [open, setOpen] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const handlePlaybackError = useCallback(() => setPlaybackFailed(true), []);

  return (
    <>
      <motion.button
        type="button"
        className="listing-tour-trigger"
        onClick={() => {
          setPlaybackFailed(false);
          setOpen(true);
        }}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.98 }}
      >
        <span className="listing-tour-trigger-icon">
          <Move3d aria-hidden="true" />
        </span>
        <span>
          <small>Room tour</small>
          Explore in 360°
        </span>
        <Expand aria-hidden="true" />
      </motion.button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="tour-dialog-content" showCloseButton={false}>
          <div className="tour-dialog-header">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                Drag or swipe to look around. Scroll or pinch to zoom.
              </DialogDescription>
            </DialogHeader>
            <span className="tour-demo-badge">
              {isDemo ? "Demo tour" : "360° tour"}
            </span>
            <button
              type="button"
              className="tour-dialog-close"
              aria-label="Close 360 degree tour"
              onClick={() => setOpen(false)}
            >
              <X aria-hidden="true" />
            </button>
          </div>

          <div className="tour-viewer-frame">
            {open && !playbackFailed && (
              <SphereVideoViewer
                source={source}
                onError={handlePlaybackError}
              />
            )}
            {playbackFailed && (
              <output className="tour-viewer-loading">
                The 360° video could not load. Please try again later.
              </output>
            )}
          </div>

          <div className="tour-dialog-footer">
            <p>
              {isDemo
                ? "This is a demonstration video. Contact us to arrange a viewing of the actual room."
                : "Contact RentDeer to arrange a viewing."}
            </p>
            {contactAction}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
