import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';

type EscrowAction =
  | 'confirm_delivery'
  | 'release_funds'
  | 'cancel_deal'
  | 'open_dispute'
  | 'admin_refund'
  | 'admin_release'
  | 'submit_rating';

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createAdminClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function adjustUserBalance(
  adminDb: ReturnType<typeof getServiceClient>,
  userId: string,
  delta: number
) {
  const nowIso = new Date().toISOString();

  const { data: wallet, error: fetchErr } = await adminDb
    .from('wallets')
    .select('id, balance')
    .eq('user_id', userId)
    .maybeSingle();

  if (fetchErr) {
    throw new Error('Unable to load user wallet.');
  }

  if (!wallet) {
    const initialBalance = Math.max(0, Number(delta.toFixed(2)));
    const { data: created, error: insertErr } = await adminDb
      .from('wallets')
      .insert([{ user_id: userId, balance: initialBalance, updated_at: nowIso }])
      .select('balance')
      .single();

    if (insertErr || !created) {
      throw new Error('Failed to create user wallet.');
    }
    return Number(created.balance);
  }

  const currentBalance = Number(wallet.balance || 0);
  const newBalance = Math.max(0, Number((currentBalance + delta).toFixed(2)));

  const { error: updateErr } = await adminDb
    .from('wallets')
    .update({ balance: newBalance, updated_at: nowIso })
    .eq('user_id', userId);

  if (updateErr) {
    throw new Error('Failed to update user wallet balance.');
  }

  return newBalance;
}

export async function POST(request: Request) {
  try {
    const serverSupabase = await createServerClient();
    const {
      data: { user },
      error: authErr,
    } = await serverSupabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const action = body?.action as EscrowAction | undefined;
    const conversationId = body?.conversationId as string | undefined;

    if (!action || !conversationId) {
      return NextResponse.json(
        { error: 'Missing action or conversationId.' },
        { status: 400 }
      );
    }

    const adminDb = getServiceClient();

    const { data: chat, error: chatErr } = await adminDb
      .from('conversations')
      .select(
        'id, buyer_id, seller_id, admin_id, escrow_step, status, product_id, product_name, product_price'
      )
      .eq('id', conversationId)
      .single();

    if (chatErr || !chat) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    }

    const isBuyer = chat.buyer_id === user.id;
    const isSeller = chat.seller_id === user.id;
    const isAssignedAdmin = chat.admin_id === user.id;

    if (!isBuyer && !isSeller && !isAssignedAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const basePrice = parseFloat(String(chat.product_price || 0));

    // 1. SELLER: CONFIRM DELIVERY (Step 1 -> Step 2, idempotent)
if (action === 'confirm_delivery') {
  if (!isSeller || chat.status !== 'active') {
    return NextResponse.json(
      { error: 'Delivery can only be confirmed by the seller on an active deal.' },
      { status: 400 }
    );
  }

  if ((chat.escrow_step || 1) >= 2) {
    return NextResponse.json({
      ok: true,
      escrow_step: chat.escrow_step,
      alreadyConfirmed: true,
    });
  }

  const systemText =
    '📦 Seller has marked the logs as delivered. Buyer, please verify and release funds.';

  const { data: updatedChat, error: stepErr } = await adminDb
    .from('conversations')
    .update({ escrow_step: 2, last_message: systemText, updated_at: nowIso })
    .eq('id', chat.id)
    .eq('escrow_step', 1)
    .select('id, escrow_step')
    .maybeSingle();

  if (stepErr) {
    throw stepErr;
  }

  // Another request already moved this conversation to step 2
  if (!updatedChat) {
    return NextResponse.json({ ok: true, escrow_step: 2, alreadyConfirmed: true });
  }

  await adminDb.from('messages').insert([
    {
      conversation_id: chat.id,
      sender_id: user.id,
      content: systemText,
      type: 'system',
    },
  ]);

  await adminDb.from('notifications').insert([
    {
      user_id: chat.buyer_id,
      title: 'Logs Delivered',
      message: `The seller delivered the logs for "${chat.product_name}". Please verify and release funds.`,
      icon: 'fas fa-box-open',
      is_read: false,
      type: 'alert',
      created_at: nowIso,
    },
  ]);

  return NextResponse.json({ ok: true, escrow_step: 2 });
}


    // 2. BUYER: RELEASE FUNDS (Step 2 -> Step 3 & Completed)
    if (action === 'release_funds') {
      if (!isBuyer) {
        return NextResponse.json(
          { error: 'Only the buyer can release escrow funds.' },
          { status: 403 }
        );
      }
      if (chat.status === 'completed' || chat.status === 'cancelled') {
        return NextResponse.json(
          { error: 'This transaction is already finalized.' },
          { status: 409 }
        );
      }
      if (chat.status === 'disputed') {
        return NextResponse.json(
          { error: 'Funds are frozen due to an active dispute.' },
          { status: 400 }
        );
      }

      await adjustUserBalance(adminDb, chat.seller_id, basePrice);

      if (chat.product_id) {
        const { data: verifyRow } = await adminDb
          .from('verifications')
          .select('data')
          .eq('id', chat.product_id)
          .single();

        if (verifyRow?.data) {
          const parsed =
            typeof verifyRow.data === 'string'
              ? JSON.parse(verifyRow.data)
              : verifyRow.data;
          parsed.status = 'sold';

          await adminDb
            .from('verifications')
            .update({ status: 'sold', data: parsed })
            .eq('id', chat.product_id);
        }
      }

      const systemText = '✅ Funds released! Transaction completed successfully.';

      await adminDb
        .from('conversations')
        .update({
          escrow_step: 3,
          status: 'completed',
          last_message: systemText,
          updated_at: nowIso,
        })
        .eq('id', chat.id);

      await adminDb.from('messages').insert([
        {
          conversation_id: chat.id,
          sender_id: user.id,
          content: systemText,
          type: 'system',
        },
      ]);

      await adminDb.from('notifications').insert([
        {
          user_id: chat.seller_id,
          title: 'Payment Received',
          message: `Funds for "${chat.product_name}" (₦${chat.product_price}) were added to your wallet.`,
          icon: 'fas fa-wallet',
          is_read: false,
          type: 'success',
          created_at: nowIso,
        },
      ]);

      return NextResponse.json({ ok: true, escrow_step: 3, status: 'completed' });
    }

    // 3. BUYER OR SELLER: CANCEL DEAL & REFUND BUYER (Only at Step 1)
    if (action === 'cancel_deal') {
      if (chat.status !== 'active' || (chat.escrow_step || 1) !== 1) {
        return NextResponse.json(
          { error: 'Deal can only be cancelled before delivery confirmation.' },
          { status: 400 }
        );
      }

      const feeRate = basePrice === 1500 ? 0.05 : 0.03;
      const totalRefund = Number((basePrice + basePrice * feeRate).toFixed(2));

      await adjustUserBalance(adminDb, chat.buyer_id, totalRefund);

      const systemText = `❌ Deal Cancelled. ₦${chat.product_price} was refunded to the buyer.`;

      await adminDb
        .from('conversations')
        .update({
          status: 'cancelled',
          last_message: systemText,
          updated_at: nowIso,
        })
        .eq('id', chat.id);

      await adminDb.from('messages').insert([
        {
          conversation_id: chat.id,
          sender_id: user.id,
          content: systemText,
          type: 'system',
        },
      ]);

      const notifyTargetId = isBuyer ? chat.seller_id : chat.buyer_id;
      const initiator = isBuyer ? 'Buyer' : 'Seller';

      await adminDb.from('notifications').insert([
        {
          user_id: notifyTargetId,
          title: 'Deal Cancelled',
          message: `The ${initiator} cancelled the deal for "${chat.product_name}". Funds returned to buyer.`,
          icon: 'fas fa-history',
          is_read: false,
          type: 'alert',
          created_at: nowIso,
        },
      ]);

      return NextResponse.json({ ok: true, status: 'cancelled' });
    }

    // 4. OPEN DISPUTE
    if (action === 'open_dispute') {
      const reason = String(body?.reason || '').trim();
      const details = String(body?.details || '').trim();

      if (!reason || !details) {
        return NextResponse.json(
          { error: 'Dispute reason and details are required.' },
          { status: 400 }
        );
      }

      if (chat.status === 'cancelled' || chat.status === 'completed') {
        return NextResponse.json(
          { error: 'Cannot open a dispute on a closed transaction.' },
          { status: 400 }
        );
      }

      const systemMsg = `⚠️ DISPUTE OPENED\nReason: ${reason}\nDetails: ${details}`;

      const { error: disputeErr } = await adminDb.from('disputes').insert([
        {
          conversation_id: chat.id,
          buyer_id: chat.buyer_id,
          seller_id: chat.seller_id,
          reason,
          description: details,
          status: 'open',
        },
      ]);

      if (disputeErr) throw disputeErr;

      await adminDb
        .from('conversations')
        .update({
          status: 'disputed',
          last_message: `⚠️ Dispute: ${reason}`,
          updated_at: nowIso,
        })
        .eq('id', chat.id);

      await adminDb.from('messages').insert([
        {
          conversation_id: chat.id,
          sender_id: user.id,
          content: systemMsg,
          type: 'system',
        },
      ]);

      return NextResponse.json({ ok: true, status: 'disputed' });
    }

    // 5. ADMIN DISPUTE RESOLUTION
    if (action === 'admin_refund' || action === 'admin_release') {
      if (!isAssignedAdmin || chat.status !== 'disputed') {
        return NextResponse.json(
          { error: 'Only the assigned moderator can resolve an active dispute.' },
          { status: 403 }
        );
      }

      let systemText = '';
      if (action === 'admin_refund') {
        await adjustUserBalance(adminDb, chat.buyer_id, basePrice);
        systemText = '⚖️ Admin resolved: Refunded to Buyer.';
      } else {
        await adjustUserBalance(adminDb, chat.seller_id, basePrice);
        systemText = '⚖️ Admin resolved: Released to Seller.';
      }

      await adminDb
        .from('disputes')
        .update({ status: 'resolved', resolved_at: nowIso })
        .eq('conversation_id', chat.id);

      await adminDb
        .from('conversations')
        .update({
          status: 'completed',
          last_message: systemText,
          updated_at: nowIso,
        })
        .eq('id', chat.id);

      await adminDb.from('messages').insert([
        {
          conversation_id: chat.id,
          sender_id: user.id,
          content: systemText,
          type: 'system',
        },
      ]);

      return NextResponse.json({ ok: true, status: 'completed' });
    }

    // 6. SUBMIT RATING & UPDATE SELLER TRUST SCORE
    if (action === 'submit_rating') {
      if (!isBuyer || chat.status !== 'completed') {
        return NextResponse.json(
          { error: 'Only the buyer can rate a completed transaction.' },
          { status: 403 }
        );
      }

      const rating = Math.min(100, Math.max(0, Number(body?.rating ?? 100)));
      const comment = String(body?.comment || '').trim();

      const { data: existingReview } = await adminDb
        .from('reviews')
        .select('id')
        .eq('conversation_id', chat.id)
        .maybeSingle();

      if (existingReview) {
        return NextResponse.json(
          { error: 'You have already submitted feedback for this transaction.' },
          { status: 409 }
        );
      }

      const { error: revErr } = await adminDb.from('reviews').insert([
        {
          conversation_id: chat.id,
          reviewer_id: user.id,
          seller_id: chat.seller_id,
          rating,
          comment,
        },
      ]);

      if (revErr) throw revErr;

      const boost = rating >= 90 ? 1.5 : rating >= 50 ? 0.5 : -3.0;

      const { data: sellerProfile } = await adminDb
        .from('profiles')
        .select('trust_score')
        .eq('id', chat.seller_id)
        .single();

      const currentScore = Number(sellerProfile?.trust_score ?? 50);
      const nextScore = Math.min(100, Math.max(0, Number((currentScore + boost).toFixed(2))));

      await adminDb
        .from('profiles')
        .update({ trust_score: nextScore })
        .eq('id', chat.seller_id);

      return NextResponse.json({ ok: true, trust_score: nextScore });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: any) {
    console.error('[ESCROW API ERROR]', err);
    return NextResponse.json(
      { error: err?.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
