import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    
    // Authenticate user securely on the server
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized request." }, { status: 401 });
    }

    const body = await request.json();
    const { seller_id, action } = body;

    if (!seller_id || !["follow", "unfollow"].includes(action)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    if (user.id === seller_id) {
      return NextResponse.json({ error: "You cannot follow your own account." }, { status: 400 });
    }

    // Initialize Service Role Client to bypass RLS for reading seller details and inserting notifications
    const serviceClient = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    if (action === "unfollow") {
      const { error } = await serviceClient
        .from("seller_followers")
        .delete()
        .eq("follower_id", user.id)
        .eq("seller_id", seller_id);

      if (error) throw error;
    } else {
      const { error } = await serviceClient
        .from("seller_followers")
        .insert({ follower_id: user.id, seller_id });

      if (error && error.code !== "23505") throw error; // Ignore duplicate follows

      if (!error || error.code !== "23505") {
        // 1. Fetch Follower's Username
        const { data: followerProfile } = await serviceClient
          .from("profiles")
          .select("username")
          .eq("id", user.id)
          .maybeSingle();

        const followerName = followerProfile?.username || "Someone";
        const notificationTitle = "New Follower";
        const notificationMessage = `@${followerName} started following your seller account.`;

        // 2. Insert In-App Database Notification
        await serviceClient.from("notifications").insert({
          user_id: seller_id,
          title: notificationTitle,
          message: notificationMessage,
          is_read: false,
          type: "follower",
        });

        // 3. Fetch Seller's Profile Details for Telegram
        const { data: sellerProfile, error: sellerErr } = await serviceClient
          .from("profiles")
          .select("telegram_notifications, telegram_chat_id")
          .eq("id", seller_id)
          .maybeSingle();

        if (sellerErr) {
          console.error("Error fetching seller profile:", sellerErr);
        }

        // 4. Send Telegram Message safely using HTML parse_mode
        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        const telegramEnabled = Boolean(sellerProfile?.telegram_notifications);
        const chatId = sellerProfile?.telegram_chat_id;

        if (telegramEnabled && chatId && botToken) {
          // Helper function to escape HTML special characters
          const escapeHtml = (text: string) =>
            text
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;");

          const safeTitle = escapeHtml(notificationTitle);
          const safeMessage = escapeHtml(notificationMessage);

          const telegramText = `🔔 <b>${safeTitle}</b>\n\n${safeMessage}`;

          const teleRes = await fetch(
            `https://api.telegram.org/bot${botToken}/sendMessage`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: chatId,
                text: telegramText,
                parse_mode: "HTML",
              }),
            }
          );

          const teleData = await teleRes.json();

          if (!teleRes.ok) {
            console.error("Telegram API Error:", teleData);
          } else {
            console.log("Telegram notification sent successfully to chat_id:", chatId);
          }
        } else {
          console.log("Telegram notification skipped. Reason:", {
            telegramEnabled,
            hasChatId: Boolean(chatId),
            hasBotToken: Boolean(botToken),
          });
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Follow API error:", err);
    return NextResponse.json({ error: err.message || "Internal server error." }, { status: 500 });
  }
}
