"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import Lightbox from "yet-another-react-lightbox";

type PropertyGalleryProps = {
  alt: string;
  className?: string;
  images: string[];
  label?: string;
  priority?: boolean;
};

export default function PropertyGallery({
  alt,
  className,
  images,
  label,
  priority = false,
}: PropertyGalleryProps) {
  const slides = useMemo(
    () =>
      [...new Set(images.filter(Boolean))].map((src, index) => ({
        alt: `${alt} image ${index + 1}`,
        src,
      })),
    [alt, images],
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (slides.length === 0) {
    return null;
  }

  const activeIndex = Math.min(selectedIndex, slides.length - 1);
  const showPrevious = () =>
    setSelectedIndex((activeIndex - 1 + slides.length) % slides.length);
  const showNext = () => setSelectedIndex((activeIndex + 1) % slides.length);

  return (
    <div
      className={
        className ? `property-gallery ${className}` : "property-gallery"
      }
    >
      <button
        type="button"
        className="property-gallery-trigger"
        aria-label={`Open ${alt} image ${activeIndex + 1} in fullscreen`}
        onClick={() => setLightboxOpen(true)}
      >
        <Image
          src={slides[activeIndex].src}
          alt={slides[activeIndex].alt}
          fill
          priority={priority}
          sizes="(max-width: 700px) 100vw, 55vw"
        />
      </button>
      {label && <span className="property-gallery-label">{label}</span>}
      {slides.length > 1 && (
        <div className="property-gallery-controls">
          <button
            type="button"
            onClick={showPrevious}
            aria-label="Previous photo"
          >
            <span aria-hidden="true">←</span>
          </button>
          <span aria-live="polite">
            {activeIndex + 1} / {slides.length}
          </span>
          <button type="button" onClick={showNext} aria-label="Next photo">
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
      <Lightbox
        open={lightboxOpen}
        close={() => setLightboxOpen(false)}
        index={activeIndex}
        slides={slides}
        on={{ view: ({ index }) => setSelectedIndex(index) }}
      />
    </div>
  );
}
