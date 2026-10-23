import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { listingId } = await request.json();

    // 1. Verify that the user actually owns a valid completed order for this listing using user client
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, status")
      .eq("buyer_id", user.id)
      .eq("listing_id", listingId)
      .in("status", ["Completed", "completed", "paid", "PAID"])
      .maybeSingle();

    if (orderError || !order) {
      return NextResponse.json({ error: "No valid completed order found for this listing." }, { status: 403 });
    }

    // 2. Initialize an admin/service-role client to securely fetch the vault data, bypassing RLS
    const adminSupabase = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data: vaultData, error: vaultError } = await adminSupabase
      .from("listing_delivery_vault")
      .select("*")
      .eq("listing_id", listingId)
      .maybeSingle();

    if (vaultError || !vaultData) {
      return NextResponse.json({ error: "Vault credentials record not found." }, { status: 404 });
    }

    // 3. Format payload text for download
    const credentialsContent = [
      "=========================================",
      " ACCMARKET SECURE DELIVERY VAULT PACKAGE ",
      "=========================================",
      `Listing ID: ${listingId}`,
      `Downloaded At: ${new Date().toUTCString()}`,
      "-----------------------------------------",
      `Encrypted Payload: ${vaultData.encrypted_payload}`,
      `Encryption Nonce: ${vaultData.encryption_nonce}`,
      `Auth Tag: ${vaultData.encryption_auth_tag}`,
      `Key Version: ${vaultData.encryption_key_version}`,
      "=========================================",
    ].join("\n");

    return NextResponse.json({
      success: true,
      credentials: credentialsContent,
    });
  } catch (err: any) {
    console.error("Vault API crash:", err);
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}
