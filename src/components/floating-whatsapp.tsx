"use client";

import { MessageCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { generalWhatsappHref } from "@/lib/contact-links";
import { useSiteSettings } from "@/lib/use-site-settings";

export default function FloatingWhatsapp() {
  const pathname = usePathname();
  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname.startsWith("/auth/")
  ) {
    return null;
  }

  return <GeneralWhatsappLink />;
}

function GeneralWhatsappLink() {
  const { settings, contactPending } = useSiteSettings();
  return (
    <a
      className="floating-whatsapp"
      href={
        contactPending
          ? undefined
          : generalWhatsappHref(settings?.tenantWhatsapp)
      }
      target="_blank"
      rel="noreferrer"
      aria-label="Ask RentDeer a general question on WhatsApp"
    >
      <MessageCircle aria-hidden="true" /> WhatsApp
    </a>
  );
}
