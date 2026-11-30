"use client";

import { MessageCircle } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  listingWhatsappHref,
  rentDeerContactNumber,
} from "@/lib/contact-links";
import { useSiteSettings } from "@/lib/use-site-settings";

const subscribe = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").origin;
  } catch {
    return "";
  }
};

export default function ListingWhatsappLink({
  listingPath,
  propertyTitle,
  unitTitle,
  className,
  compact = false,
}: {
  listingPath: string;
  propertyTitle: string;
  unitTitle?: string;
  className: string;
  compact?: boolean;
}) {
  const { settings, contactPending } = useSiteSettings();
  const origin = useSyncExternalStore(subscribe, browserOrigin, serverOrigin);
  const listingUrl = /^https?:\/\//i.test(origin)
    ? new URL(listingPath, origin).href
    : undefined;

  return (
    <a
      className={className}
      href={
        contactPending
          ? undefined
          : listingWhatsappHref({
              phone: settings?.tenantWhatsapp || rentDeerContactNumber,
              propertyTitle,
              unitTitle,
              listingUrl,
            })
      }
      target="_blank"
      rel="noreferrer"
      aria-label={`Ask about ${unitTitle ?? propertyTitle} on WhatsApp`}
    >
      {compact ? "WhatsApp" : "Ask on WhatsApp"}{" "}
      <MessageCircle aria-hidden="true" />
    </a>
  );
}
