"use client";

import { Viewer } from "@photo-sphere-viewer/core";
import { EquirectangularVideoAdapter } from "@photo-sphere-viewer/equirectangular-video-adapter";
import { VideoPlugin } from "@photo-sphere-viewer/video-plugin";
import { useEffect, useRef } from "react";

type SphereVideoViewerProps = {
  source: string;
  onError: () => void;
};

export default function SphereVideoViewer({
  source,
  onError,
}: SphereVideoViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    let viewer: Viewer;
    try {
      viewer = new Viewer({
        container: containerRef.current,
        adapter: EquirectangularVideoAdapter.withConfig({
          autoplay: false,
          muted: true,
        }),
        plugins: [
          [
            VideoPlugin,
            {
              bigbutton: false,
              progressbar: true,
            },
          ],
        ],
        caption: "360° tour",
        defaultZoomLvl: 45,
        mousemove: true,
        touchmoveTwoFingers: false,
        keyboard: "fullscreen",
        loadingTxt: "Preparing your 360° tour…",
        navbar: [
          "videoPlay",
          "videoVolume",
          "videoTime",
          "zoom",
          "caption",
          "fullscreen",
        ],
      });
    } catch {
      onError();
      return;
    }

    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.playsInline = true;
    video.loop = true;
    video.muted = true;
    video.preload = "metadata";
    video.src = source;

    let active = true;
    viewer.setPanorama({ source: video }).catch(() => {
      if (active) onError();
    });
    return () => {
      active = false;
      viewer.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [source, onError]);

  return <div className="sphere-video-viewer" ref={containerRef} />;
}
