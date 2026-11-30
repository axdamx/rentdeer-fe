import { enquiryEmailContent, rentDeerEmail } from "@/lib/contact-links";
import type { EnquiryInput } from "@/lib/listing-schema";
import { getSiteSettings } from "@/lib/site-settings";

export async function sendEnquiryEmail(input: EnquiryInput) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ENQUIRY_EMAIL_FROM;
  if (!apiKey || !from) {
    console.warn("Enquiry email needs RESEND_API_KEY and ENQUIRY_EMAIL_FROM.");
    return false;
  }

  const { subject, body } = enquiryEmailContent(input);
  try {
    const { companyEmail } = await getSiteSettings();
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [companyEmail || rentDeerEmail],
        reply_to: input.email,
        subject,
        text: body,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (response.ok) return true;
    console.error(
      "Enquiry email provider rejected the request",
      response.status,
    );
  } catch (error) {
    console.error("Unable to send the enquiry email", error);
  }
  return false;
}
