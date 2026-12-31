export type ProfileLite = {
  id: string;
  username: string;
  avatar_url?: string | null;
  last_seen?: string | null;
  show_online?: boolean | null;
  trust_score?: number | null;
  role?: string | null;
};

export type MessageItem = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  type: 'text' | 'image' | 'file' | 'system' | 'deleted' | string;
  is_read?: boolean;
  created_at: string;
  file_name?: string | null;
  reply_to_id?: string | null;
  sender?: ProfileLite | null;
  reply_to?: {
    id: string;
    content: string;
    type: string;
    sender_id: string;
    sender?: { username?: string | null } | null;
  } | null;
};

export type ConversationItem = {
  id: string;
  last_message?: string | null;
  updated_at: string;
  buyer_id: string;
  seller_id: string;
  admin_id?: string | null;
  escrow_step: number;
  status: 'active' | 'disputed' | 'completed' | 'cancelled' | string;
  product_id?: string | null;
  product_name?: string | null;
  product_price?: number | string | null;
  seller?: ProfileLite | null;
  buyer?: ProfileLite | null;
  messages?: { is_read: boolean; sender_id: string }[];
};

export const PLATFORM_LOGOS: Record<string, string> = {
  instagram: '/images/instagram.png',
  twitter: '/images/twitter.png',
  tiktok: '/images/tiktok.png',
  facebook: '/images/facebook.png',
  snapchat: '/images/snapchat.png',
  reddit: '/images/reddit.png',
  twitch: '/images/twitch.png',
  discord: '/images/discord.png',
  linkedin: '/images/linkedin.png',
  pinterest: '/images/pinterest.png',
  gmail: '/images/gmail.png',
  outlook: '/images/outlook.png',
  yahoo: '/images/yahoo.png',
  rambler: '/images/rambler.png',
  hotmail: '/images/hotmail.png',
  protonmail: '/images/protonmail.png',
  gmx: '/images/gmx.png',
  yandex: '/images/yandex.png',
  o2: '/images/o2.png',
  mail_ru: '/images/mail.ru.png',
  mail_com: '/images/mail.com.png',
  atomicmail: '/images/atomicmail.png',
  onet: '/images/onet.png',
  aol: '/images/aol.png',
};

export const DISPUTE_REASONS = [
  { value: 'no_delivery', label: "Seller hasn't sent details" },
  { value: 'wrong_acc', label: 'Account is not as described' },
  { value: 'recovered', label: 'Account was recovered' },
  { value: 'invalid_login', label: 'Login details are not working' },
  { value: 'email_not_changed', label: 'Email cannot be changed' },
  { value: 'missing_items', label: 'Items/skins/levels promised are missing' },
  { value: 'account_banned', label: 'Account is banned or restricted' },
  { value: 'seller_not_responding', label: 'Seller stopped responding' },
  { value: 'partial_delivery', label: 'Seller only delivered part of the deal' },
  { value: 'security_issue', label: 'Account still linked to seller (phone/email)' },
  { value: 'fake_account', label: 'Account appears fake or stolen' },
];

export function formatChatListTime(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatMessageTime(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  const label =
    date.toDateString() === now.toDateString()
      ? 'Today'
      : date.toDateString() === yesterday.toDateString()
      ? 'Yesterday'
      : date.toLocaleDateString([], { month: 'short', day: 'numeric' });

  return `${label}, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function formatPresence(partner?: ProfileLite | null) {
  if (!partner?.show_online || !partner?.last_seen) {
    return { text: 'Offline', online: false };
  }
  const diffSeconds = Math.floor((Date.now() - new Date(partner.last_seen).getTime()) / 1000);
  if (diffSeconds < 60) {
    return { text: 'Online', online: true };
  }
  const lastSeen = new Date(partner.last_seen);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const timeStr = lastSeen.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (lastSeen.toDateString() === now.toDateString()) {
    return { text: `Last seen at ${timeStr}`, online: false };
  }
  if (lastSeen.toDateString() === yesterday.toDateString()) {
    return { text: `Last seen yesterday at ${timeStr}`, online: false };
  }
  return {
    text: `Last seen ${lastSeen.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`,
    online: false,
  };
}
