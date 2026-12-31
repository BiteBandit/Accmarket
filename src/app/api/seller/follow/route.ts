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

    // Initialize Service Role Client to bypass RLS for reading/writing profiles and sending notifications
    const serviceClient = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // 1. Fetch current buyer's profile (to update 'following')
    const { data: buyerProfile, error: buyerError } = await serviceClient
      .from("profiles")
      .select("following")
      .eq("id", user.id)
      .single();

    if (buyerError) throw buyerError;

    let currentFollowing: string[] = Array.isArray(buyerProfile?.following)
      ? buyerProfile.following
      : [];

    // 2. Fetch target seller's profile (to update 'followers')
    const { data: sellerProfile, error: sellerError } = await serviceClient
      .from("profiles")
      .select("followers, telegram_notifications, telegram_chat_id")
      .eq("id", seller_id)
      .single();

    if (sellerError) throw sellerError;

    let currentFollowers: string[] = Array.isArray(sellerProfile?.followers)
      ? sellerProfile.followers
      : [];

    let isNewFollow = false;

    if (action === "unfollow") {
      currentFollowing = currentFollowing.filter((id) => id !== seller_id);
      currentFollowers = currentFollowers.filter((id) => id !== user.id);
    } else {
      if (!currentFollowing.includes(seller_id)) {
        currentFollowing.push(seller_id);
        isNewFollow = true;
      }
      if (!currentFollowers.includes(user.id)) {
        currentFollowers.push(user.id);
      }
    }

    // 3. Update buyer's profile 'following' array
    const { error: updateBuyerError } = await serviceClient
      .from("profiles")
      .update({ following: currentFollowing })
      .eq("id", user.id);

    if (updateBuyerError) throw updateBuyerError;

    // 4. Update seller's profile 'followers' array
    const { error: updateSellerError } = await serviceClient
      .from("profiles")
      .update({ followers: currentFollowers })
      .eq("id", seller_id);

    if (updateSellerError) throw updateSellerError;

    // 5. Trigger notifications only if it's a new follow action
    if (action === "follow" && isNewFollow) {
      // Fetch Follower's Username
      const { data: followerProfile } = await serviceClient
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .maybeSingle();

      const followerName = followerProfile?.username || "Someone";
      const notificationTitle = "New Follower";
      const notificationMessage = `@${followerName} started following your seller account.`;

      // Insert In-App Database Notification
      await serviceClient.from("notifications").insert({
        user_id: seller_id,
        title: notificationTitle,
        message: notificationMessage,
        is_read: false,
        type: "follower",
      });

      // Send Telegram Message safely using HTML parse_mode
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const telegramEnabled = Boolean(sellerProfile?.telegram_notifications);
      const chatId = sellerProfile?.telegram_chat_id;

      if (telegramEnabled && chatId && botToken) {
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

    return NextResponse.json({ success: true, following: currentFollowing });
  } catch (err: any) {
    console.error("Follow API error:", err);
    return NextResponse.json({ error: err.message || "Internal server error." }, { status: 500 });
  }
}
