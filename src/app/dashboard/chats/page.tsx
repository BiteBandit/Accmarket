'use client';

import { useState, useEffect, useRef, useCallback, Suspense, FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  ConversationItem,
  DISPUTE_REASONS,
  MessageItem,
} from '@/types/chats';
import {
  DesktopSidebar,
  MobileHeader,
  MobileMenuDrawer,
  DesktopHeader,
  BottomNav,
} from '@/components/navigation';
import { ChatSidebar } from '@/components/chats/ChatSidebar';
import { EscrowHeaderBar } from '@/components/chats/EscrowHeaderBar';
import { MessageList } from '@/components/chats/MessageList';
import { MessageComposer } from '@/components/chats/MessageComposer';
import { EscrowModals } from '@/components/chats/EscrowModals';

type NavProfile = {
  username?: string | null;
  email?: string | null;
  avatar_url?: string | null;
};

const SOCIAL_HANDLE_REDIRECTION =
  /(?:my|hit\s*me\s*up\s*on|message\s*me\s*on|add\s*me\s*on|dm\s*me|contact\s*me|text\s*me|whatsapp\s*me|chat\s*on)\s*(?:ig|instagram|snap|snapchat|tg|telegram|whatsapp|wa|twitter|x|phone|number)/i;

async function callEscrowApi(payload: Record<string, unknown>) {
  const res = await fetch('/api/escrow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Escrow action failed.');
  }
  return data;
}

function ChatsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const initialId = searchParams.get('id');

  const [currentUser, setCurrentUser] = useState<{ id: string; email?: string } | null>(null);
  const [navProfile, setNavProfile] = useState<NavProfile | null>(null);
  const [hasUnread, setHasUnread] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(initialId);
  const [activeChat, setActiveChat] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [mobileChatOpen, setMobileChatOpen] = useState(Boolean(initialId));

  const [searchQuery, setSearchQuery] = useState('');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [replyingTo, setReplyingTo] = useState<MessageItem | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isReleasingFunds, setIsReleasingFunds] = useState(false);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState(DISPUTE_REASONS[0].value);
  const [disputeDetails, setDisputeDetails] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const [ratingOpen, setRatingOpen] = useState(false);
  const [ratingValue, setRatingValue] = useState(100);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

const [isConfirmingDelivery, setIsConfirmingDelivery] = useState(false);


  const [bannerNotice, setBannerNotice] = useState<{
    type: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const showNotice = useCallback(
    (type: 'info' | 'success' | 'warning' | 'error', text: string) => {
      setBannerNotice({ type, text });
    },
    []
  );

  const markMessagesAsRead = useCallback(
    async (convId: string, userId: string) => {
      await supabase
        .from('messages')
        .update({ is_read: true })
        .eq('conversation_id', convId)
        .neq('sender_id', userId)
        .eq('is_read', false);
    },
    [supabase]
  );

  const loadConversations = useCallback(
    async (userId: string, currentActiveId: string | null) => {
      const { data, error } = await supabase
        .from('conversations')
        .select(
          `
          id, last_message, updated_at, buyer_id, seller_id, admin_id,
          escrow_step, status, product_id, product_name, product_price,
          seller:profiles!conversations_seller_id_fkey(id, username, avatar_url, last_seen, show_online, trust_score),
          buyer:profiles!conversations_buyer_id_fkey(id, username, avatar_url, last_seen, show_online, trust_score),
          messages(is_read, sender_id)
        `
        )
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId},admin_id.eq.${userId}`)
        .order('updated_at', { ascending: false });

      if (!error && data) {
        const mapped = (data as unknown as ConversationItem[]).map((c) => {
          if (c.id === currentActiveId && c.messages) {
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.sender_id !== userId ? { ...m, is_read: true } : m
              ),
            };
          }
          return c;
        });

        setConversations(mapped);

        const anyUnreadMsg = mapped.some((c) =>
          (c.messages || []).some(
            (m) => m.is_read === false && m.sender_id !== userId && c.id !== currentActiveId
          )
        );
        setHasUnread(anyUnreadMsg);
      }
    },
    [supabase]
  );

  const loadChatDetails = useCallback(
    async (convId: string, userId: string) => {
      const { data: chatData } = await supabase
        .from('conversations')
        .select(
          `
          *,
          seller:profiles!conversations_seller_id_fkey(id, username, avatar_url, last_seen, show_online, trust_score),
          buyer:profiles!conversations_buyer_id_fkey(id, username, avatar_url, last_seen, show_online, trust_score)
        `
        )
        .eq('id', convId)
        .single();

      if (chatData) {
        const typedChat = chatData as unknown as ConversationItem;
        setActiveChat(typedChat);

        if (typedChat.escrow_step === 0) {
          const systemText =
            '💰 Payment confirmed. Funds are now held in Escrow. Seller, please send the login details here so the buyer can verify the account.';
          const nowIso = new Date().toISOString();
          await supabase
            .from('conversations')
            .update({ escrow_step: 1, last_message: systemText, updated_at: nowIso })
            .eq('id', convId);
          await supabase.from('messages').insert([
            {
              conversation_id: convId,
              sender_id: userId,
              content: systemText,
              type: 'system',
            },
          ]);
          setActiveChat((prev) =>
            prev ? { ...prev, escrow_step: 1, last_message: systemText } : prev
          );
        }
      }

      const { data: msgData } = await supabase
        .from('messages')
        .select(
          `
          *,
          sender:profiles(id, username, avatar_url, role, trust_score),
          reply_to:messages!reply_to_id(id, content, type, sender_id, sender:profiles(username))
        `
        )
        .eq('conversation_id', convId)
        .order('created_at', { ascending: true });

      if (msgData) {
        setMessages(msgData as unknown as MessageItem[]);
      }

      await markMessagesAsRead(convId, userId);
    },
    [supabase, markMessagesAsRead]
  );

  useEffect(() => {
    let heartbeat: number | undefined;
    let mounted = true;

    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted) return;
      if (!user) {
        router.replace('/login');
        return;
      }

      setCurrentUser({ id: user.id, email: user.email });

      const { data: profileRow } = await supabase
        .from('profiles')
        .select('username, email, avatar_url, show_online')
        .eq('id', user.id)
        .single();

      if (mounted) {
        setNavProfile({
          username: profileRow?.username || null,
          email: profileRow?.email || user.email || null,
          avatar_url: profileRow?.avatar_url || null,
        });
      }

      await loadConversations(user.id, activeChatId);

      const pingPresence = async () => {
        const { data: profile } = await supabase
          .from('profiles')
          .select('show_online')
          .eq('id', user.id)
          .single();

        if (profile?.show_online) {
          await supabase
            .from('profiles')
            .update({ last_seen: new Date().toISOString() })
            .eq('id', user.id);
        }
      };

      await pingPresence();
      heartbeat = window.setInterval(pingPresence, 20000);
    }

    void init();
    return () => {
      mounted = false;
      if (heartbeat) window.clearInterval(heartbeat);
    };
  }, [supabase, router, activeChatId, loadConversations]);

  useEffect(() => {
    if (!activeChatId || !currentUser) return;

    void loadChatDetails(activeChatId, currentUser.id);

    const msgChannel = supabase
      .channel(`chat-${activeChatId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeChatId}`,
        },
        async (payload) => {
          const newRow = payload.new as MessageItem;
          if (newRow.type === 'system') {
            setMessages((prev) =>
              prev.some((m) => m.id === newRow.id) ? prev : [...prev, newRow]
            );
          } else {
            const { data: fullMsg } = await supabase
              .from('messages')
              .select(
                `
                *,
                sender:profiles(id, username, avatar_url, role, trust_score),
                reply_to:messages!reply_to_id(id, content, type, sender_id, sender:profiles(username))
              `
              )
              .eq('id', newRow.id)
              .single();

            if (fullMsg) {
              setMessages((prev) =>
                prev.some((m) => m.id === (fullMsg as MessageItem).id)
                  ? prev
                  : [...prev, fullMsg as unknown as MessageItem]
              );
            }
          }

          if (newRow.sender_id !== currentUser.id) {
            await markMessagesAsRead(activeChatId, currentUser.id);
          }
          void loadConversations(currentUser.id, activeChatId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeChatId}`,
        },
        (payload) => {
          const updated = payload.new as MessageItem;
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
          );
        }
      )
      .subscribe();

    const convChannel = supabase
      .channel(`conv-${activeChatId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'conversations',
          filter: `id=eq.${activeChatId}`,
        },
        (payload) => {
          setActiveChat((prev) =>
            prev ? { ...prev, ...(payload.new as ConversationItem) } : prev
          );
          void loadConversations(currentUser.id, activeChatId);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(msgChannel);
      void supabase.removeChannel(convChannel);
    };
  }, [activeChatId, currentUser, supabase, loadChatDetails, markMessagesAsRead, loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  const handleListAccountClick = () => {
    router.push('/dashboard/listings?create=1');
  };

  const selectConversation = (conv: ConversationItem) => {
    if (selectMode) {
      const deletable = conv.status === 'cancelled' || conv.status === 'completed';
      if (!deletable) {
        showNotice('info', 'Only completed or cancelled chats can be selected for deletion.');
        return;
      }
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(conv.id)) next.delete(conv.id);
        else next.add(conv.id);
        return next;
      });
      return;
    }

    setActiveChatId(conv.id);
    setMobileChatOpen(true);
    setMenuOpen(false);
    setReplyingTo(null);
    const url = new URL(window.location.href);
    url.searchParams.set('id', conv.id);
    window.history.replaceState({}, '', url.toString());
  };

  const handleBackToList = async () => {
    if (activeChatId && currentUser) {
      await markMessagesAsRead(activeChatId, currentUser.id);
      await loadConversations(currentUser.id, null);
    }
    setMobileChatOpen(false);
    setActiveChatId(null);
    setActiveChat(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('id');
    window.history.replaceState({}, '', url.toString());
  };

  const handleDeleteSelected = async () => {
    if (!currentUser || selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);

    await supabase.from('messages').delete().in('conversation_id', ids);
    const { data: deleted, error } = await supabase
      .from('conversations')
      .delete()
      .in('id', ids)
      .select();

    if (error) {
      showNotice('error', error.message || 'Could not delete selected conversations.');
      return;
    }

    if (activeChatId && selectedIds.has(activeChatId)) {
      setActiveChatId(null);
      setActiveChat(null);
      setMobileChatOpen(false);
    }

    setSelectedIds(new Set());
    setSelectMode(false);
    await loadConversations(currentUser.id, activeChatId);
    showNotice('success', `Deleted ${deleted?.length || ids.length} conversation(s).`);
  };

  const handleSendMessage = async () => {
    if (!messageText.trim() || !activeChatId || !currentUser || sending) return;
    const trimmed = messageText.trim();

    const isStructured =
      trimmed.includes('|') ||
      trimmed.includes(' / ') ||
      trimmed.includes('`') ||
      trimmed.split('\n').length >= 3;

    if (!isStructured && SOCIAL_HANDLE_REDIRECTION.test(trimmed)) {
      showNotice(
        'warning',
        'To protect your escrow coverage, sharing external social handles or taking chats off-platform is restricted.'
      );
      return;
    }

    setSending(true);
    const replyId = replyingTo?.id || null;
    setMessageText('');
    setReplyingTo(null);

    try {
      const { error } = await supabase.from('messages').insert([
        {
          conversation_id: activeChatId,
          sender_id: currentUser.id,
          content: trimmed,
          type: 'text',
          is_read: false,
          reply_to_id: replyId,
        },
      ]);

      if (!error) {
        await supabase
          .from('conversations')
          .update({ last_message: trimmed, updated_at: new Date().toISOString() })
          .eq('id', activeChatId);
      }
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!file || !activeChatId || !currentUser || uploading) return;
    setUploading(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
      const path = `${activeChatId}/${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('chat-attachments')
        .upload(path, file);

      if (uploadErr) throw uploadErr;

      const {
        data: { publicUrl },
      } = supabase.storage.from('chat-attachments').getPublicUrl(path);

      const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext);
      await supabase.from('messages').insert([
        {
          conversation_id: activeChatId,
          sender_id: currentUser.id,
          content: publicUrl,
          type: isImage ? 'image' : 'file',
          is_read: false,
          reply_to_id: replyingTo?.id || null,
          file_name: file.name,
        },
      ]);

      setReplyingTo(null);
      await supabase
        .from('conversations')
        .update({
          last_message: isImage ? '📷 Image' : `📁 ${file.name}`,
          updated_at: new Date().toISOString(),
        })
        .eq('id', activeChatId);
    } catch (err: any) {
      showNotice('error', err?.message || 'Attachment upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMessage = async (msg: MessageItem) => {
    if (!currentUser || msg.sender_id !== currentUser.id) return;
    if (['disputed', 'cancelled', 'completed'].includes(activeChat?.status || '')) {
      showNotice(
        'error',
        'Messages cannot be deleted once a dispute is opened or a deal closes.'
      );
      return;
    }
await supabase
      .from('messages')
      .update({
        content: '🚫 This message was deleted',
        type: 'deleted',
        reply_to_id: null,
      })
      .eq('id', msg.id);
  };

  const handleConfirmDelivery = async () => {
  if (!activeChat || !currentUser || isConfirmingDelivery) return;
  if ((activeChat.escrow_step || 1) >= 2 || activeChat.status !== 'active') return;

  setIsConfirmingDelivery(true);
  setMenuOpen(false);
  setActiveChat((prev) => (prev ? { ...prev, escrow_step: 2 } : prev));

  try {
    await callEscrowApi({ action: 'confirm_delivery', conversationId: activeChat.id });
    showNotice(
      'success',
      'Delivery confirmed! Buyer has been notified to verify and release funds.'
    );
  } catch (err: any) {
    setActiveChat((prev) => (prev ? { ...prev, escrow_step: 1 } : prev));
    showNotice('error', err?.message || 'Could not confirm delivery.');
  } finally {
    setIsConfirmingDelivery(false);
  }
};


  const handleReleaseFunds = async () => {
    if (!activeChat || !currentUser || isReleasingFunds) return;
    if (activeChat.status === 'completed') return;

    setIsReleasingFunds(true);
    setMenuOpen(false);
    try {
      await callEscrowApi({ action: 'release_funds', conversationId: activeChat.id });
      setActiveChat((prev) =>
        prev ? { ...prev, escrow_step: 3, status: 'completed' } : prev
      );
      setRatingOpen(true);
    } catch (err: any) {
      showNotice('error', err?.message || 'Unable to release funds right now.');
    } finally {
      setIsReleasingFunds(false);
    }
  };

  const handleCancelDeal = async () => {
    if (!activeChat || !currentUser) return;
    if (['cancelled', 'completed'].includes(activeChat.status)) return;
    setMenuOpen(false);

    try {
      await callEscrowApi({ action: 'cancel_deal', conversationId: activeChat.id });
      setActiveChat((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
      showNotice('info', 'Deal cancelled and buyer refunded.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Could not cancel deal.');
    }
  };

  const handleSubmitDispute = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeChat || !currentUser || !disputeDetails.trim() || submittingDispute) return;

    setSubmittingDispute(true);
    const reasonLabel =
      DISPUTE_REASONS.find((r) => r.value === disputeReason)?.label || disputeReason;

    try {
      await callEscrowApi({
        action: 'open_dispute',
        conversationId: activeChat.id,
        reason: reasonLabel,
        details: disputeDetails.trim(),
      });
      setActiveChat((prev) => (prev ? { ...prev, status: 'disputed' } : prev));
      setDisputeOpen(false);
      setDisputeDetails('');
      showNotice('warning', 'Dispute opened. Funds are frozen while a moderator reviews.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to open dispute.');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const handleAdminResolution = async (action: 'refund' | 'release') => {
    if (!activeChat || !currentUser) return;
    setMenuOpen(false);

    try {
      await callEscrowApi({
        action: action === 'refund' ? 'admin_refund' : 'admin_release',
        conversationId: activeChat.id,
      });
      setActiveChat((prev) => (prev ? { ...prev, status: 'completed' } : prev));
      showNotice('success', 'Dispute resolved.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Admin action failed.');
    }
  };

  const handleSubmitRating = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeChat || !currentUser || submittingRating) return;

    setSubmittingRating(true);
    try {
      await callEscrowApi({
        action: 'submit_rating',
        conversationId: activeChat.id,
        rating: ratingValue,
        comment: ratingComment.trim(),
      });
      setRatingOpen(false);
      setRatingValue(100);
      setRatingComment('');
      showNotice('success', 'Rating submitted! Seller trust score updated.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Could not submit rating.');
    } finally {
      setSubmittingRating(false);
    }
  };

  const filteredConversations = conversations.filter((conv) => {
    if (!searchQuery.trim()) return true;
    const isAdmin = currentUser?.id === conv.admin_id;
    const partner = isAdmin
      ? conv.buyer
      : currentUser?.id === conv.buyer_id
      ? conv.seller
      : conv.buyer;
    const q = searchQuery.toLowerCase();
    return (
      partner?.username?.toLowerCase().includes(q) ||
      conv.product_name?.toLowerCase().includes(q)
    );
  });

  const isBuyer = currentUser ? activeChat?.buyer_id === currentUser.id : false;
  const isSeller = currentUser ? activeChat?.seller_id === currentUser.id : false;
  const isAssignedAdmin = currentUser ? activeChat?.admin_id === currentUser.id : false;
  const status = activeChat?.status || 'active';

  const partnerProfile = activeChat
    ? isAssignedAdmin
      ? activeChat.buyer
      : isBuyer
      ? activeChat.seller
      : activeChat.buyer
    : null;

  const isComposerLocked =
    !activeChat ||
    status === 'cancelled' ||
    status === 'completed' ||
    (status === 'disputed' && !activeChat.admin_id);

  const lockMessage = !activeChat
    ? 'Select a conversation to start messaging.'
    : status === 'disputed' && !activeChat.admin_id
    ? 'Dispute opened. Waiting for an admin moderator to join...'
    : status === 'cancelled' || status === 'completed'
    ? `Transaction ${status.toUpperCase()} — Messaging disabled`
    : '';

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#111827] selection:bg-blue-100">
      <DesktopSidebar
        profile={navProfile}
        hasUnread={hasUnread}
        onSignOut={handleSignOut}
        onListAccountClick={handleListAccountClick}
      />

{!mobileChatOpen && (
  <MobileHeader setMobileMenuOpen={setMobileMenuOpen} />
)}

      <MobileMenuDrawer
        isOpen={mobileMenuOpen}
        setIsOpen={setMobileMenuOpen}
        profile={navProfile}
        hasUnread={hasUnread}
        onSignOut={handleSignOut}
        onListAccountClick={handleListAccountClick}
      />

      <main
  className={`flex flex-col lg:pl-[260px] ${
    mobileChatOpen
      ? 'fixed inset-0 z-40 h-[100dvh] w-full overflow-hidden bg-white pb-0 lg:static lg:min-h-screen lg:h-auto lg:w-auto'
      : 'min-h-screen pb-[76px] lg:pb-0'
  }`}
>
        <div className={`${mobileChatOpen ? 'hidden lg:block' : ''}`}>
  <DesktopHeader
    profile={navProfile}
    hasUnread={hasUnread}
    pageTitle="Messages"
    sectionLabel="Escrow Workspace"
  />
</div>

        {bannerNotice && (
          <div
            role="status"
            className={`mx-3 mt-3 sm:mx-6 rounded-xl border px-4 py-3
              flex items-center justify-between gap-3 text-sm font-medium
              shadow-sm animate-in fade-in duration-200
              ${
                bannerNotice.type === 'error'
                  ? 'bg-red-50 border-red-100 text-red-700'
                  : bannerNotice.type === 'warning'
                  ? 'bg-amber-50 border-amber-100 text-amber-800'
                  : bannerNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-100 text-emerald-700'
                  : 'bg-blue-50 border-blue-100 text-blue-700'
              }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="shrink-0">
                {bannerNotice.type === 'success'
                  ? '✓'
                  : bannerNotice.type === 'error'
                  ? '!'
                  : bannerNotice.type === 'warning'
                  ? '⚠'
                  : 'ℹ'}
              </span>
              <span className="truncate">{bannerNotice.text}</span>
            </div>

            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center
                hover:bg-black/5 transition-colors"
            >
              ✕
            </button>
          </div>
        )}

        <div className="flex flex-1 min-h-0 flex-col px-0 pt-0 lg:px-6 lg:pt-5">
  <div
    className={`mx-auto flex w-full max-w-[1600px] min-h-0 overflow-hidden bg-white ${
  mobileChatOpen
    ? 'h-full rounded-none border-0 shadow-none lg:h-[calc(100dvh-120px)] lg:rounded-[24px] lg:border lg:border-[#e8edf4] lg:lg:shadow-[0_8px_40px_rgba(15,23,42,0.04)]'
    : 'flex-1 h-full min-h-0 max-h-none rounded-none border-0 shadow-none lg:h-[calc(100dvh-120px)] lg:min-h-[540px] lg:max-h-[1000px] lg:rounded-[24px] lg:border lg:border-[#e8edf4] lg:shadow-[0_8px_40px_rgba(15,23,42,0.04)]'
}`}
  >
            <ChatSidebar
              conversations={filteredConversations}
              currentUserId={currentUser?.id}
              activeChatId={activeChatId}
              mobileChatOpen={mobileChatOpen}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectMode={selectMode}
              selectedIds={selectedIds}
              onToggleSelectMode={() => {
                setSelectMode((v) => !v);
                setSelectedIds(new Set());
              }}
              onDeleteSelected={handleDeleteSelected}
              onSelectConversation={selectConversation}
            />

            <section
              className={`flex-1 flex flex-col min-w-0 bg-white
                ${
                  !mobileChatOpen
                    ? 'hidden md:flex'
                    : 'flex'
                }`}
            >
              {!activeChat ? (
                <div className="flex-1 flex items-center justify-center p-6">
                  <div className="max-w-sm text-center">
                    <div
                      className="mx-auto mb-5 w-[72px] h-[72px] rounded-2xl
                        bg-[#f1f5ff] border border-[#e3eaff]
                        flex items-center justify-center text-3xl"
                    >
                      💬
                    </div>

                    <h2 className="text-lg font-bold tracking-tight text-[#101828]">
                      Your conversations
                    </h2>

                    <p className="mt-2 text-sm leading-6 text-[#8a94a6]">
                      Select a conversation to view messages, manage your escrow
                      transaction, and communicate securely with your buyer or seller.
                    </p>

                    <div className="mt-5 inline-flex items-center gap-2 rounded-full
                      bg-[#f8fafc] border border-[#edf0f5] px-3 py-1.5
                      text-[11px] font-medium text-[#64748b]">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Secure escrow messaging
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <EscrowHeaderBar
  chat={activeChat}
  partnerProfile={partnerProfile}
  isBuyer={isBuyer}
  isSeller={isSeller}
  isAssignedAdmin={isAssignedAdmin}
  menuOpen={menuOpen}
  onToggleMenu={() => setMenuOpen((o) => !o)}
  onCloseMenu={() => setMenuOpen(false)}
  onBackToList={handleBackToList}
  onConfirmDelivery={handleConfirmDelivery}
  isConfirmingDelivery={isConfirmingDelivery}
  onReleaseFunds={handleReleaseFunds}
  isReleasingFunds={isReleasingFunds}
  onCancelDeal={handleCancelDeal}
  onOpenDispute={() => setDisputeOpen(true)}
  onAdminResolution={handleAdminResolution}
/>


                  <MessageList
                    messages={messages}
                    currentUserId={currentUser?.id}
                    status={status}
                    onReplyMessage={(m) => setReplyingTo(m)}
                    onDeleteMessage={handleDeleteMessage}
                    messagesEndRef={messagesEndRef}
                  />

                  <MessageComposer
                    locked={isComposerLocked}
                    lockMessage={lockMessage}
                    replyingTo={replyingTo}
                    currentUserId={currentUser?.id}
                    onCancelReply={() => setReplyingTo(null)}
                    messageText={messageText}
                    onMessageTextChange={setMessageText}
                    onSendMessage={handleSendMessage}
                    sending={sending}
                    uploading={uploading}
                    fileInputRef={fileInputRef}
                    onFileSelected={(f) => void handleFileUpload(f)}
                  />
                </>
              )}
            </section>
          </div>
        </div>
      </main>

      {!mobileChatOpen && <BottomNav hasUnread={hasUnread} />}

      <EscrowModals
        disputeOpen={disputeOpen}
        onCloseDispute={() => setDisputeOpen(false)}
        disputeReason={disputeReason}
        onDisputeReasonChange={setDisputeReason}
        disputeDetails={disputeDetails}
        onDisputeDetailsChange={setDisputeDetails}
        submittingDispute={submittingDispute}
        onSubmitDispute={handleSubmitDispute}
        ratingOpen={ratingOpen}
        onCloseRating={() => setRatingOpen(false)}
        ratingValue={ratingValue}
        onRatingValueChange={setRatingValue}
        ratingComment={ratingComment}
        onRatingCommentChange={setRatingComment}
        submittingRating={submittingRating}
        onSubmitRating={handleSubmitRating}
      />
    </div>
  );
}

export default function ChatsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f1f5f9] text-sm font-medium text-[#6b7280]">
          Loading chats...
        </div>
      }
    >
      <ChatsWorkspace />
    </Suspense>
  );
}