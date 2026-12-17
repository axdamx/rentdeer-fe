"use client";

import { ArrowUpRight, Check, Copy, MapPin, Share2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function ShareLink({
  label,
  url,
  openMap = false,
}: {
  label: string;
  url: string;
  openMap?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("manual");
    }
  }

  return (
    <div className="property-share-field">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id}>{label}</label>
        {openMap && (
          <a href={url} target="_blank" rel="noreferrer">
            Open in Google Maps <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        )}
      </div>
      <div className="property-share-url">
        <input
          id={id}
          ref={input}
          value={url}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => setStatus("idle")}
        />
        <button
          type="button"
          onClick={copyLink}
          onBlur={() => setStatus("idle")}
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          {status === "copied" ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Copy size={16} aria-hidden="true" />
          )}
          <span aria-live="polite">
            {status === "copied" ? "Copied" : "Copy"}
          </span>
        </button>
      </div>
      {status === "manual" && (
        <p role="alert">
          Use your device’s Copy command to copy the selected link.
        </p>
      )}
    </div>
  );
}

export default function PropertyShareDialog({
  title,
  address,
  mapsUrl,
}: {
  title: string;
  address: string;
  mapsUrl: string;
}) {
  const [propertyUrl, setPropertyUrl] = useState("");
  const dialog = useRef<HTMLDivElement>(null);

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) {
          setPropertyUrl(window.location.origin + window.location.pathname);
        }
      }}
    >
      <DialogTrigger className="property-share-trigger">
        <Share2 size={16} aria-hidden="true" /> Share
      </DialogTrigger>
      <DialogContent
        ref={dialog}
        initialFocus={dialog}
        className="property-share-dialog"
      >
        <DialogHeader>
          <DialogTitle>Share property</DialogTitle>
          <DialogDescription>
            <strong>{title}</strong>
            <span className="flex items-start gap-1.5">
              <MapPin
                size={16}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {address}
            </span>
          </DialogDescription>
        </DialogHeader>
        <ShareLink label="Property link" url={propertyUrl} />
        <ShareLink label="Map link" url={mapsUrl} openMap />
      </DialogContent>
    </Dialog>
  );
}
