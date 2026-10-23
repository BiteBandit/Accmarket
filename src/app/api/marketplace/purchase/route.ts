import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    
    // 1. Authenticate buyer securely
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized request. Please log in." }, { status: 401 });
    }

    const body = await request.json();
    const { listingId } = body;

    if (!listingId) {
      return NextResponse.json({ error: "Listing ID is required." }, { status: 400 });
    }

    // Initialize Service Role Client to manage secure cross-table escrow operations safely
    const serviceClient = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // 2. Fetch Listing details
    const { data: listing, error: listingError } = await serviceClient
      .from("listings")
      .select("id, seller_id, price, account_username, platform, status")
      .eq("id", listingId)
      .maybeSingle();

    if (listingError || !listing) {
      return NextResponse.json({ error: "Listing not found." }, { status: 404 });
    }

    const validStatuses = ["approved", "active"];
    if (listing.status && !validStatuses.includes(listing.status.toLowerCase())) {
      return NextResponse.json({ error: "This listing is no longer available for purchase." }, { status: 400 });
    }

    if (listing.seller_id === user.id) {
      return NextResponse.json({ error: "You cannot purchase your own listing." }, { status: 400 });
    }

    const listingPrice = Number(listing.price || 0);

    // 3. Check Buyer Wallet Balance
    const { data: buyerWallet, error: walletError } = await serviceClient
      .from("wallets")
      .select("id, available_balance, escrow_balance")
      .eq("user_id", user.id)
      .maybeSingle();

    if (walletError || !buyerWallet) {
      return NextResponse.json({ error: "Buyer wallet profile not found." }, { status: 400 });
    }

    const currentAvailable = Number(buyerWallet.available_balance || 0);
    const currentEscrow = Number(buyerWallet.escrow_balance || 0);

    if (currentAvailable < listingPrice) {
      return NextResponse.json({ error: "Insufficient available balance in your wallet." }, { status: 400 });
    }

    // 4. Move funds from available_balance to escrow_balance in buyer's wallet
    const { error: updateWalletErr } = await serviceClient
      .from("wallets")
      .update({
        available_balance: currentAvailable - listingPrice,
        escrow_balance: currentEscrow + listingPrice,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id);

    if (updateWalletErr) throw updateWalletErr;

    // 5. Update the listing status from approved/active to "in-escrow"
    const { error: updateListingErr } = await serviceClient
      .from("listings")
      .update({ status: "in-escrow" })
      .eq("id", listing.id);

    if (updateListingErr) throw updateListingErr;

    // 6. Create a new row in the orders table
    const { error: orderError } = await serviceClient
      .from("orders")
      .insert({
        buyer_id: user.id,
        seller_id: listing.seller_id,
        listing_id: listing.id,
        amount: listingPrice.toString(),
        status: "paid",
      });

    if (orderError) throw orderError;

    // 7. Create a new row in the conversations table
    const { data: conversation, error: convError } = await serviceClient
      .from("conversations")
      .insert({
        listing_id: listing.id,
        buyer_id: user.id,
        seller_id: listing.seller_id,
        platform: listing.platform || "general",
        price: listingPrice.toFixed(2),
        status: "active",
      })
      .select("id")
      .single();

    if (convError || !conversation) throw convError || new Error("Failed to create conversation.");

    // 8. Insert into buyer's transactions table
    const { error: txError } = await serviceClient
      .from("transactions")
      .insert({
        user_id: user.id,
        type: "escrow_lock",
        amount: listingPrice.toString(),
        status: "completed",
        description: `Escrow deposit for @${listing.account_username}`,
      });

    if (txError) throw txError;

    // 9. Fetch Buyer's username for notification message
    const { data: buyerProfile } = await serviceClient
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .maybeSingle();

    const buyerName = buyerProfile?.username || "A buyer";
    const notifTitle = "New Order / Escrow Started";
    const notifMessage = `@${buyerName} initiated a purchase for your @${listing.account_username} listing (₦${listingPrice.toLocaleString()}). Funds have been moved to escrow and the listing is now in escrow.`;

    // 10. Insert In-App Database Notification for Seller
    await serviceClient.from("notifications").insert({
      user_id: listing.seller_id,
      title: notifTitle,
      message: notifMessage,
      is_read: false,
      type: "purchase",
    });

    // 11. Check and Send Telegram Notification to Seller if enabled
    const { data: sellerProfile } = await serviceClient
      .from("profiles")
      .select("telegram_notifications, telegram_chat_id")
      .eq("id", listing.seller_id)
      .maybeSingle();

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (sellerProfile?.telegram_notifications && sellerProfile?.telegram_chat_id && botToken) {
      const escapeHtml = (text: string) =>
        text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      const telegramText = `🛒 <b>${escapeHtml(notifTitle)}</b>\n\n${escapeHtml(notifMessage)}`;

      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: sellerProfile.telegram_chat_id,
          text: telegramText,
          parse_mode: "HTML",
        }),
      }).catch((err) => console.error("Telegram purchase notification error:", err));
    }

    // 12. Return success and the conversation ID for client redirection
    return NextResponse.json({ success: true, conversation_id: conversation.id });
  } catch (err: any) {
    console.error("Purchase API error:", err);
    return NextResponse.json({ error: err.message || "Internal server error." }, { status: 500 });
  }
}
