
import { Resend } from "resend";

const resendApiKey = process.env.RESEND_API_KEY;
const audienceId = process.env.RESEND_AUDIENCE_ID;

const resend = resendApiKey ? new Resend(resendApiKey) : null;

interface AddContactInput {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
}

export async function addContactToResend({
  email,
  firstName,
  lastName,
}: AddContactInput) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is missing");
  }

  if (!audienceId) {
    throw new Error("RESEND_AUDIENCE_ID is missing");
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    throw new Error("Email address is required");
  }

  const { data, error } = await resend.contacts.create({
    email: normalizedEmail,
    firstName: firstName?.trim() || undefined,
    lastName: lastName?.trim() || undefined,
    audienceId,
  });

  if (error) {
    console.error("[Resend] Contact creation failed:", error);
    throw new Error(error.message || "Unable to create Resend contact");
  }

  console.log("[Resend] Contact created:", normalizedEmail);

  return data;
}
