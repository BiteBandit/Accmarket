import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { decryptCredentials } from "@/lib/server/encryption";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS }
  );
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatLabel(key: string): string {
  const labels: Record<string, string> = {
    email: "Account Email Address",
    email_password: "Email Password",
    username: "Account Username",
    password: "Account Password",
    two_factor_code: "Two-Step Verification Key",
    two_factor_enabled: "Two-Step Verification Status",
    recovery_email: "Recovery Email Address",
    phone: "Phone Number",
    backup_codes: "Backup Security Codes",
    secret_key: "Security Key",
  };

  const normalized = key.toLowerCase().trim();

  if (labels[normalized]) return labels[normalized];

  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatCredentialValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (value && typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }

  return "";
}

function getCredentialEntries(credentials: Record<string, unknown>) {
  return Object.entries(credentials)
    .filter(([key, value]) => {
      if (!key.trim() || value === null || value === undefined) return false;
      if (typeof value === "boolean") return false; // Filters out boolean flags
      return formatCredentialValue(value).trim().length > 0;
    })
    .map(([key, value]) => ({
      key,
      label: formatLabel(key),
      value: formatCredentialValue(value),
    }));
}


function buildCredentialPlainText({
  orderId,
  listingId,
  credentials,
}: {
  orderId: string;
  listingId: string;
  credentials: Record<string, unknown>;
}): string {
  const generatedAt = new Date();
  const dateStr = generatedAt.toUTCString();
  const entries = getCredentialEntries(credentials);

  let output = `ACCMARKET SECURE DELIVERY\n`;
  output += `----------------------------------------\n`;
  output += `Order: ${orderId}\n`;
  output += `Listing: ${listingId}\n`;
  output += `Generated: ${dateStr}\n\n`;
  output += `CREDENTIALS:\n`;
  output += `----------------------------------------\n\n`;

  if (entries.length === 0) {
    output += `No credential fields available in this package.\n\n`;
  } else {
    entries.forEach(({ label, value }, index) => {
      output += `${index + 1}. ${label}: ${value}\n`;
    });
  }

  output += `\n----------------------------------------\n`;
  output += `SECURITY NOTICE:\n`;
  output += `Keep these details private. Do not share or forward this file publicly.\n`;

  return output;
}

function buildCredentialHtml({
  orderId,
  listingId,
  credentials,
}: {
  orderId: string;
  listingId: string;
  credentials: Record<string, unknown>;
}): string {
  const generatedAt = new Date();

  const date = generatedAt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const time = generatedAt.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });

  const entries = getCredentialEntries(credentials);

  const credentialCards = entries.length
    ? entries
        .map(
          ({ label, value }, index) =>
            `<article class="credential-card">
              <div class="credential-heading">
                <span class="field-index">${String(index + 1).padStart(2, "0")}</span>
                <span class="field-label">${escapeHtml(label)}</span>
                <span class="private-badge">
                  <span class="private-dot"></span> PRIVATE
                </span>
              </div>
              <div class="credential-value">${escapeHtml(value)}</div>
            </article>`
        )
        .join("")
    : `<div class="empty-state">
        <div class="empty-icon">!</div>
        <h3>No credential fields available</h3>
        <p>Please contact AccMarket support and provide your order reference.</p>
      </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="referrer" content="no-referrer">
  <title>AccMarket | Secure Delivery</title>
  <style>
    :root {
      --brand: #0b1e5b;
      --brand-dark: #07143f;
      --brand-light: #edf2ff;
      --ink: #111827;
      --muted: #64748b;
      --line: #e5eaf2;
      --paper: #ffffff;
      --canvas: #f1f4f9;
      --green: #16794b;
      --green-bg: #eaf8f0;
    }

    * { box-sizing: border-box; }
    html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

    body {
      margin: 0;
      padding: 38px 18px;
      color: var(--ink);
      background: var(--canvas);
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.65;
      -webkit-font-smoothing: antialiased;
    }

    .document {
      width: 100%;
      max-width: 790px;
      margin: 0 auto;
      overflow: hidden;
      background: var(--paper);
      border: 1px solid #e1e7f0;
      border-radius: 20px;
      box-shadow: 0 24px 80px rgba(11, 30, 91, .09);
    }

    .accent {
      height: 5px;
      background: linear-gradient(90deg, #0b1e5b, #3457b7 58%, #a6bbff);
    }

    .hero {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      padding: 35px 40px 30px;
      color: #fff;
      background: linear-gradient(135deg, #07143f 0%, #0b1e5b 58%, #1c397e 100%);
    }

    .brand-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .brand-mark {
      display: grid;
      width: 45px;
      height: 45px;
      flex: 0 0 45px;
      place-items: center;
      border: 1px solid rgba(255,255,255,.23);
      border-radius: 13px;
      background: rgba(255,255,255,.11);
      color: #fff;
      font-size: 22px;
      font-weight: 900;
      letter-spacing: -1.5px;
    }

    .brand-name {
      color: #fff;
      font-size: 20px;
      font-weight: 850;
      letter-spacing: -.7px;
      line-height: 1.2;
    }

    .brand-subtitle {
      margin-top: 4px;
      color: #c6d4ff;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 1.8px;
      text-transform: uppercase;
    }

    .document-badge {
      padding: 7px 11px;
      border: 1px solid rgba(255,255,255,.24);
      border-radius: 999px;
      color: #e6ecff;
      background: rgba(255,255,255,.05);
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1px;
      white-space: nowrap;
    }

    .hero-content {
      margin-top: 40px;
    }

    .eyebrow {
      color: #b7c8ff;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 2px;
      text-transform: uppercase;
    }

    h1 {
      max-width: 500px;
      margin: 9px 0 12px;
      color: #fff;
      font-size: clamp(29px, 5vw, 39px);
      font-weight: 850;
      letter-spacing: -1.5px;
      line-height: 1.12;
    }

    .hero-description {
      max-width: 460px;
      margin: 0;
      color: #d4defb;
      font-size: 12px;
      line-height: 1.9;
    }

    .trust-line {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 27px;
      padding-top: 19px;
      border-top: 1px solid rgba(255,255,255,.16);
      color: #e2eaff;
      font-size: 10px;
      font-weight: 650;
    }

    .trust-icon {
      display: grid;
      width: 27px;
      height: 27px;
      flex: 0 0 27px;
      place-items: center;
      border: 1px solid rgba(255,255,255,.17);
      border-radius: 9px;
      background: rgba(255,255,255,.1);
      font-size: 13px;
    }

    .main {
      padding: 34px 40px 37px;
    }

    .section-title-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 19px;
    }

    .section-title {
      margin: 0;
      color: var(--brand-dark);
      font-size: 17px;
      font-weight: 850;
      letter-spacing: -.45px;
    }

    .section-subtitle {
      margin: 4px 0 0;
      color: var(--muted);
      font-size: 11px;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 10px;
      border: 1px solid #ccebd9;
      border-radius: 999px;
      color: var(--green);
      background: var(--green-bg);
      font-size: 9px;
      font-weight: 850;
      letter-spacing: .5px;
      white-space: nowrap;
    }

    .status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #20a464;
    }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 33px;
    }

    .summary-card {
      min-width: 0;
      padding: 16px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #fbfcff;
      break-inside: avoid;
    }

    .summary-label {
      margin-bottom: 7px;
      color: var(--muted);
      font-size: 9px;
      font-weight: 800;
      letter-spacing: .85px;
      text-transform: uppercase;
    }

    .summary-value {
      color: var(--brand-dark);
      font-size: 11px;
      font-weight: 750;
      line-height: 1.7;
      overflow-wrap: anywhere;
    }

    .credential-section-heading {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }

    .heading-icon {
      display: grid;
      width: 37px;
      height: 37px;
      flex: 0 0 37px;
      place-items: center;
      border: 1px solid #dce5ff;
      border-radius: 11px;
      color: var(--brand);
      background: var(--brand-light);
      font-size: 17px;
      font-weight: 800;
    }

    .credential-section-heading h2 {
      margin: 0;
      color: var(--brand-dark);
      font-size: 17px;
      font-weight: 850;
      letter-spacing: -.45px;
    }

    .credential-intro {
      margin: 0 0 19px;
      color: var(--muted);
      font-size: 11px;
      line-height: 1.85;
    }

    .credential-card {
      margin-top: 12px;
      padding: 17px 18px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #fff;
      break-inside: avoid;
    }

    .credential-heading {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }

    .field-index {
      display: grid;
      width: 28px;
      height: 28px;
      flex: 0 0 28px;
      place-items: center;
      border-radius: 8px;
      color: var(--brand);
      background: var(--brand-light);
      font-size: 10px;
      font-weight: 850;
    }

    .field-label {
      flex: 1;
      color: #52617a;
      font-size: 9px;
      font-weight: 850;
      letter-spacing: .9px;
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }

    .private-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 7px;
      border-radius: 6px;
      color: #64748b;
      background: #f1f5f9;
      font-size: 8px;
      font-weight: 850;
      letter-spacing: .5px;
    }

    .private-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: #94a3b8;
    }

    .credential-value {
      padding: 13px 14px;
      border: 1px solid #e7ecf5;
      border-radius: 9px;
      color: #172554;
      background: #f7f9ff;
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.85;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
      user-select: text;
    }

    .empty-state {
      padding: 29px 18px;
      border: 1px dashed #cbd5e1;
      border-radius: 12px;
      text-align: center;
    }

    .empty-icon {
      display: grid;
      width: 36px;
      height: 36px;
      margin: 0 auto 11px;
      place-items: center;
      border-radius: 50%;
      color: #b45309;
      background: #fff7ed;
      font-weight: 900;
    }

    .empty-state h3 {
      margin: 0 0 5px;
      color: var(--brand-dark);
      font-size: 13px;
    }

    .empty-state p {
      margin: 0;
      color: var(--muted);
      font-size: 11px;
    }

    .security-notice {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-top: 28px;
      padding: 16px;
      border: 1px solid #f2dfb1;
      border-radius: 12px;
      background: #fffaf0;
      break-inside: avoid;
    }

    .notice-icon {
      display: grid;
      width: 29px;
      height: 29px;
      flex: 0 0 29px;
      place-items: center;
      border-radius: 9px;
      color: #895b00;
      background: #ffedbd;
      font-weight: 900;
    }

    .notice-title {
      margin-bottom: 4px;
      color: #754b00;
      font-size: 10px;
      font-weight: 850;
    }

    .notice-copy {
      color: #865f18;
      font-size: 10px;
      line-height: 1.9;
    }

    .footer {
      padding: 23px 40px;
      border-top: 1px solid var(--line);
      background: #fbfcff;
    }

    .footer-brand {
      color: var(--brand);
      font-size: 13px;
      font-weight: 900;
      letter-spacing: -.3px;
    }

    .footer-copy {
      margin-top: 6px;
      color: var(--muted);
      font-size: 10px;
      line-height: 1.9;
    }

    .footer-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 16px;
      padding-top: 13px;
      border-top: 1px solid var(--line);
      color: #94a3b8;
      font-size: 8px;
      font-weight: 750;
      letter-spacing: .4px;
    }

    .print-actions {
      display: flex;
      justify-content: center;
      padding: 20px 15px 0;
    }

    .print-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      min-height: 46px;
      padding: 0 23px;
      border: 0;
      border-radius: 10px;
      color: #fff;
      background: var(--brand);
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 6px 18px rgba(11,30,91,.18);
    }

    .print-button:hover { background: #152d73; }

    .print-hint {
      margin: 10px 0 0;
      color: #64748b;
      font-size: 10px;
      text-align: center;
    }

    @page {
      size: A4;
      margin: 12mm;
    }

    @media print {
      body { padding: 0; background: #fff; font-size: 10px; }
      .document { max-width: none; overflow: visible; border: 1px solid #e1e7f0; border-radius: 0; box-shadow: none; }
      .print-actions, .print-hint { display: none !important; }
    }
  </style>
</head>
<body>
  <article class="document">
    <div class="accent"></div>
    <header class="hero">
      <div class="brand-row">
        <div class="brand">
          <div class="brand-mark">A.</div>
          <div>
            <div class="brand-name">AccMarket</div>
            <div class="brand-subtitle">Digital Marketplace</div>
          </div>
        </div>
        <div class="document-badge">PRIVATE DOCUMENT</div>
      </div>

      <div class="hero-content">
        <div class="eyebrow">Purchase delivery document</div>
        <h1>Your credentials.<br>Delivered securely.</h1>
        <p class="hero-description">
          Your purchased account information is organized below for easy reference. Keep this document private and store it securely.
        </p>
      </div>

      <div class="trust-line">
        <span class="trust-icon">&#10003;</span>
        <span>Secure delivery package &bull; Handle with care</span>
      </div>
    </header>

    <main class="main">
      <section>
        <div class="section-title-row">
          <div>
            <h2 class="section-title">Delivery overview</h2>
            <p class="section-subtitle">Reference details for your purchase.</p>
          </div>
          <div class="status-badge">
            <span class="status-dot"></span>
            DELIVERED
          </div>
        </div>

        <div class="summary-grid">
          <div class="summary-card">
            <div class="summary-label">Order reference</div>
            <div class="summary-value">${escapeHtml(orderId)}</div>
          </div>

          <div class="summary-card">
            <div class="summary-label">Document generated</div>
            <div class="summary-value">${escapeHtml(date)}<br>${escapeHtml(time)}</div>
          </div>

          <div class="summary-card">
            <div class="summary-label">Listing reference</div>
            <div class="summary-value">${escapeHtml(listingId)}</div>
          </div>

          <div class="summary-card">
            <div class="summary-label">Credential fields</div>
            <div class="summary-value">${entries.length} field${entries.length === 1 ? "" : "s"} included</div>
          </div>
        </div>
      </section>

      <section>
        <div class="credential-section-heading">
          <span class="heading-icon">&#9671;</span>
          <h2>Your account details</h2>
        </div>

        <p class="credential-intro">
          Review the information below carefully. Values are displayed as supplied in the delivery package.
        </p>

        ${credentialCards}
      </section>

      <section class="security-notice">
        <div class="notice-icon">!</div>
        <div>
          <div class="notice-title">Important security reminder</div>
          <div class="notice-copy">
            Treat these details like a password. Do not forward this document or share its contents publicly. Where supported, update passwords, review recovery options, and enable two-factor authentication. Keep this document somewhere private and secure.
          </div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <div class="footer-brand">AccMarket</div>
      <div class="footer-copy">
        Your marketplace purchase reference document.<br>
        Keep your order reference for support enquiries. Never share your password or other secret credentials with support staff.
      </div>

      <div class="footer-meta">
        <span>PRIVATE &bull; INTENDED FOR THE PURCHASER</span>
        <span>GENERATED ${escapeHtml(date)} &bull; UTC</span>
      </div>
    </footer>
  </article>
</body>
</html>`;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return jsonError("Please sign in to access your purchased credentials.", 401);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid request body.", 400);
    }

    if (!body || typeof body !== "object") {
      return jsonError("A valid request body is required.", 400);
    }

    const requestData = body as Record<string, unknown>;
    const rawListingId = requestData.listingId ?? requestData.listing_id;
    const format = requestData.format === "txt" ? "txt" : "html";

    if (typeof rawListingId !== "string" || !rawListingId.trim()) {
      return jsonError("A valid listing ID is required.", 400);
    }

    const listingId = rawListingId.trim();

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(listingId)) {
      return jsonError("Invalid listing ID.", 400);
    }

    const { data: orders, error: orderError } = await supabase
      .from("orders")
      .select("id, status")
      .eq("buyer_id", user.id)
      .eq("listing_id", listingId)
      .in("status", ["completed", "Completed", "COMPLETED"])
      .limit(1);

    if (orderError) {
      console.error("Vault order verification failed:", orderError.message);
      return jsonError("Unable to verify your purchase. Please try again.", 500);
    }

    if (!orders || orders.length === 0) {
      return jsonError(
        "A completed purchase is required before credentials can be downloaded.",
        403
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Missing server-side Supabase configuration.");
      return jsonError("Credential delivery is temporarily unavailable.", 500);
    }

    const adminSupabase = createAdminClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data: vaultData, error: vaultError } = await adminSupabase
      .from("listing_delivery_vault")
      .select(
        "encrypted_payload, encryption_nonce, encryption_auth_tag, encryption_key_version"
      )
      .eq("listing_id", listingId)
      .maybeSingle();

    if (vaultError) {
      console.error("Vault record lookup failed:", vaultError.message);
      return jsonError("Unable to retrieve the credential package.", 500);
    }

    if (!vaultData) {
      return jsonError("The credential package was not found.", 404);
    }

    let parsedCredentials: Record<string, unknown>;

    try {
      const decrypted = decryptCredentials({
        encrypted_payload: vaultData.encrypted_payload,
        encryption_nonce: vaultData.encryption_nonce,
        encryption_auth_tag: vaultData.encryption_auth_tag,
      });

      if (
        !decrypted ||
        typeof decrypted !== "object" ||
        Array.isArray(decrypted)
      ) {
        console.error("Decryption returned an unexpected data structure.");
        return jsonError("The credential package has an invalid format.", 500);
      }

      parsedCredentials = decrypted as Record<string, unknown>;
    } catch (error) {
      console.error(
        "Vault decryption failed:",
        error instanceof Error ? error.message : "Unknown decryption error"
      );

      return jsonError(
        "The credential package could not be opened. Please contact support.",
        500
      );
    }

    const payloadContent =
      format === "txt"
        ? buildCredentialPlainText({
            orderId: orders[0].id,
            listingId,
            credentials: parsedCredentials,
          })
        : buildCredentialHtml({
            orderId: orders[0].id,
            listingId,
            credentials: parsedCredentials,
          });

    return NextResponse.json(
      {
        success: true,
        credentials: payloadContent,
        format,
      },
      {
        status: 200,
        headers: NO_STORE_HEADERS,
      }
    );
  } catch (error) {
    console.error(
      "Vault download API error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return jsonError("An unexpected error occurred. Please try again.", 500);
  }
}