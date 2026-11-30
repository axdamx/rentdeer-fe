import type { EnquiryInput } from "./listing-schema";

export const rentDeerEmail = "hello.rentdeer@gmail.com";
export const rentDeerContactNumber = "0193433804";

export function normalizePhone(value: string) {
  if (!/^\+?[\d\s().-]+$/.test(value.trim())) return null;
  const digits = value.replace(/\D/g, "");
  const international = digits.startsWith("00")
    ? digits.slice(2)
    : digits.startsWith("0")
      ? `60${digits.slice(1)}`
      : digits;
  return /^[1-9]\d{7,14}$/.test(international) ? international : null;
}

export function whatsappHref(phone: string, message: string) {
  const number = normalizePhone(phone) ?? normalizePhone(rentDeerContactNumber);
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function generalWhatsappHref(phone = rentDeerContactNumber) {
  const number = normalizePhone(phone) ?? normalizePhone(rentDeerContactNumber);
  return `https://wasap.my/${number}/Hi%20RentDeer%20I%20have%20a%20general%20question`;
}

export function listingWhatsappHref({
  phone,
  propertyTitle,
  unitTitle,
  listingUrl,
}: {
  phone: string;
  propertyTitle: string;
  unitTitle?: string;
  listingUrl?: string;
}) {
  const listing = unitTitle
    ? `${unitTitle} at ${propertyTitle}`
    : propertyTitle;
  const message = `Hi RentDeer, I’d like to ask for more information about ${listing}.`;
  // Wasap.my double-encodes punctuation and non-ASCII characters in its redirect.
  return whatsappHref(
    phone,
    listingUrl ? `${message}\n\n${listingUrl}` : message,
  );
}

export function gmailComposeHref(
  email = rentDeerEmail,
  subject = "",
  body = "",
) {
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: email || rentDeerEmail,
  });
  if (subject) params.set("su", subject);
  if (body) params.set("body", body);
  return `https://mail.google.com/mail/?${params}`;
}

export function enquiryEmailContent(input: EnquiryInput) {
  return {
    subject: `RentDeer enquiry: ${input.topic.trim().replace(/\s+/g, " ")}`,
    body: [
      `From: ${input.firstName} ${input.lastName}`,
      `Email: ${input.email}`,
      ...(input.phone ? [`Phone / WhatsApp: ${input.phone}`] : []),
      ...(input.propertySlug ? [`Property: ${input.propertySlug}`] : []),
      ...(input.rentalOptionSlug
        ? [`Rental option: ${input.rentalOptionSlug}`]
        : []),
      "",
      input.message,
    ].join("\n"),
  };
}
