"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { createClient } from "@/lib/supabase/client";
import {
  DesktopSidebar,
  DesktopHeader,
  MobileHeader,
  MobileMenuDrawer,
  BottomNav,
} from "@/components/navigation";

type UserProfile = {
  id: string;
  username: string | null;
  email: string | null;
  role: string | null;
  kyc_status?: string | null;
  avatar_url?: string | null;
  trust_score?: number | null;
  is_active?: boolean | null;
};

type ListingItem = {
  id: string;
  platform: string;
  account_username: string | null;
  profile_link: string | null;
  account_age: string | null;
  account_region: string | null;
  description: string | null;
  price: number | string;
  currency: string | null;
  preview_image_url?: string | null;
  status: string;
  created_at: string;
};

type Notice = {
  type: "success" | "error" | "info";
  message: string;
};

type IconName =
  | "store"
  | "plus"
  | "trash"
  | "alert"
  | "check"
  | "close"
  | "arrow"
  | "search"
  | "filter"
  | "clock"
  | "check-circle"
  | "wallet"
  | "layers"
  | "refresh"
  | "external"
  | "chevron"
  | "calendar"
  | "shield"
  | "package"
  | "select"
  | "sort";

const BRAND = {
  milk: "#fdfdfc",
  blue: "#0b1e5b",
  black: "#111111",
  gray: "#6b7280",
  border: "#e5e7eb",
};

const STATUS_META: Record<
  string,
  { label: string; color: string; background: string; dot: string }
> = {
  pending_verification: {
    label: "Pending verification",
    color: "#92400e",
    background: "#fffbeb",
    dot: "#f59e0b",
  },
  under_review: {
    label: "Under review",
    color: "#1d4ed8",
    background: "#eff6ff",
    dot: "#3b82f6",
  },
  approved: {
    label: "Approved",
    color: "#166534",
    background: "#f0fdf4",
    dot: "#22c55e",
  },
  rejected: {
    label: "Rejected",
    color: "#991b1b",
    background: "#fef2f2",
    dot: "#ef4444",
  },
  sold: {
    label: "Sold",
    color: "#166534",
    background: "#dcfce7",
    dot: "#16a34a",
  },
  suspended: {
    label: "Suspended",
    color: "#991b1b",
    background: "#fee2e2",
    dot: "#dc2626",
  },
  "in-escrow": {
    label: "In escrow",
    color: "#6d28d9",
    background: "#f5f3ff",
    dot: "#8b5cf6",
  },
};

const PLATFORM_LABELS: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  twitter: "X",
  x: "X",
  youtube: "YouTube",
  snapchat: "Snapchat",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  discord: "Discord",
  gmail: "Gmail",
  google: "Google",
  netflix: "Netflix",
  spotify: "Spotify",
  reddit: "Reddit",
  pinterest: "Pinterest",
  linkedin: "LinkedIn",
  other: "Other",
};

function Icon({
  name,
  size = 18,
  className = "",
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true as const,
  };

  const paths: Record<IconName, React.ReactNode> = {
    store: (
      <>
        <path d="M3 9.5 4.5 4h15L21 9.5" />
        <path d="M5 10v10h14V10" />
        <path d="M9 20v-6h6v6" />
        <path d="M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="m19 6-1 14H6L5 6" />
        <path d="M10 10v6M14 10v6" />
      </>
    ),
    alert: (
      <>
        <path d="m12 3 10 18H2L12 3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    close: (
      <>
        <path d="m18 6-12 12M6 6l12 12" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14" />
        <path d="m13 6 6 6-6 6" />
      </>
    ),
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 4 4" />
      </>
    ),
    filter: (
      <>
        <path d="M4 6h16M7 12h10m-7 6h4" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    "check-circle": (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="2" />
        <path d="M3 9h18" />
        <path d="M16 14h.01" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5" />
        <path d="m3 16 9 5 9-5" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5" />
        <path d="M4 17v-5h5" />
        <path d="M5.5 9A7 7 0 0 1 18 6l2 6" />
        <path d="M18.5 15A7 7 0 0 1 6 18l-2-6" />
      </>
    ),
    external: (
      <>
        <path d="M14 4h6v6" />
        <path d="m20 4-9 9" />
        <path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
      </>
    ),
    chevron: <path d="m7 10 5 5 5-5" />,
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    package: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="M3 8v9l9 5 9-5V8" />
        <path d="M12 13v9" />
      </>
    ),
    select: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    sort: (
      <>
        <path d="M8 5v14M4 9l4-4 4 4" />
        <path d="M16 19V5m-4 10 4 4 4-4" />
      </>
    ),
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function getStatusMeta(status: string) {
  const key = (status || "unknown").toLowerCase();

  if (STATUS_META[key]) return STATUS_META[key];

  return {
    label: key
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" "),
    color: "#475569",
    background: "#f1f5f9",
    dot: "#94a3b8",
  };
}

function getPlatformLabel(platform: string) {
  const normalized = (platform || "other").toLowerCase();

  return (
    PLATFORM_LABELS[normalized] ||
    normalized.charAt(0).toUpperCase() + normalized.slice(1)
  );
}

function getPlatformLogoPath(platform: string) {
  const normalized = (platform || "other").toLowerCase();
  return `/platforms/${normalized}.png`;
}

function formatPrice(price: number | string, currency: string | null) {
  const amount = Number(price);

  if (!Number.isFinite(amount)) return "Price unavailable";

  const currencyCode = (currency || "NGN").toUpperCase();

  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toLocaleString("en-NG")}`;
  }
}

function formatDate(date: string) {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsedDate);
}

function getInitials(value: string | null | undefined) {
  const clean = (value || "").trim();

  if (!clean) return "AC";

  return clean
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function isReviewStatus(status: string) {
  return [
    "draft",
    "pending_verification",
    "under_review",
    "changes_requested",
  ].includes((status || "").toLowerCase());
}

function NoticeBanner({
  notice,
  onClose,
}: {
  notice: Notice;
  onClose: () => void;
}) {
  const styles = {
    success: {
      color: "#166534",
      background: "#f0fdf4",
      border: "#bbf7d0",
      icon: "check-circle" as const,
    },
    error: {
      color: "#991b1b",
      background: "#fef2f2",
      border: "#fecaca",
      icon: "alert" as const,
    },
    info: {
      color: "#1d4ed8",
      background: "#eff6ff",
      border: "#bfdbfe",
      icon: "alert" as const,
    },
  };

  const style = styles[notice.type];

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border px-4 py-3.5"
      style={{
        color: style.color,
        background: style.background,
        borderColor: style.border,
      }}
    >
      <Icon name={style.icon} size={19} className="mt-0.5 shrink-0" />

      <p className="flex-1 text-sm font-medium leading-6">
        {notice.message}
      </p>

      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        className="rounded-lg p-1 transition hover:bg-black/5"
      >
        <Icon name="close" size={17} />
      </button>
    </div>
  );
}

function ListingSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
        >
          <div className="aspect-[16/9] animate-pulse bg-gray-100" />

          <div className="space-y-4 p-5">
            <div className="h-4 w-24 animate-pulse rounded bg-gray-100" />
            <div className="h-5 w-3/4 animate-pulse rounded bg-gray-100" />
            <div className="h-4 w-full animate-pulse rounded bg-gray-100" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-gray-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SellerUpgradeModal({
  profile,
  onClose,
  onStartVerification,
}: {
  profile: UserProfile | null;
  onClose: () => void;
  onStartVerification: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#020617]/55 p-0 backdrop-blur-[6px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seller-access-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[520px] overflow-hidden rounded-t-[30px] border border-white/60 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.25)] sm:rounded-[30px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-[#0b1e5b]" />
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-[#0b1e5b]/[0.035]" />
        <div className="pointer-events-none absolute -left-24 top-32 h-44 w-44 rounded-full bg-[#0b1e5b]/[0.025]" />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-[#e5e7eb] bg-white text-[#9ca3af] shadow-sm transition-all duration-200 hover:border-[#d1d5db] hover:bg-[#f8fafc] hover:text-[#111111] active:scale-95"
          aria-label="Close seller access dialog"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>

        <div className="relative px-6 pb-7 pt-8 sm:px-8 sm:pb-8 sm:pt-9">
          <div className="mx-auto flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-[#d7e1ef] bg-[#f1f5fb] text-[#0b1e5b] shadow-[0_8px_25px_rgba(11,30,91,0.08)]">
            <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>

          <div className="mt-5 text-center">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-[#f8fafc] px-2.5 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0b1e5b]" />
              <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#6b7280]">
                Seller verification
              </span>
            </div>

            <h3
              id="seller-access-title"
              className="text-[22px] font-black tracking-tight text-[#111111] sm:text-2xl"
            >
              Unlock seller access
            </h3>

            <p className="mx-auto mt-2 max-w-[390px] text-xs leading-[1.7] text-[#6b7280]">
              Your current account is registered as{" "}
              <span className="font-bold uppercase text-[#0b1e5b]">
                {profile?.role || "Member"}
              </span>
              . Complete seller verification to start listing accounts and using AccMarket escrow.
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-[#e5e7eb] bg-[#f8fafc] p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0b1e5b] shadow-sm ring-1 ring-[#e5e7eb]">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#9ca3af]">
                  Current account
                </p>
                <p className="mt-0.5 truncate text-xs font-bold capitalize text-[#111111]">
                  {profile?.role || "Member"}
                </p>
              </div>

              <div className="flex items-center gap-1.5 rounded-full border border-[#d9f0e3] bg-[#f0fdf4] px-2.5 py-1">
                <svg className="h-3 w-3 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                <span className="text-[9px] font-bold text-emerald-700">Active</span>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <p className="mb-3 px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#9ca3af]">
              What you unlock
            </p>

            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#e5e7eb] bg-white p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1f5fb] text-[#0b1e5b]">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                  </svg>
                </div>
                <p className="mt-2.5 text-[11px] font-bold text-[#111111]">Secure escrow</p>
                <p className="mt-1 text-[9px] leading-relaxed text-[#9ca3af]">Trade through protected escrow.</p>
              </div>

              <div className="rounded-2xl border border-[#e5e7eb] bg-white p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1f5fb] text-[#0b1e5b]">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </div>
                <p className="mt-2.5 text-[11px] font-bold text-[#111111]">List accounts</p>
                <p className="mt-1 text-[9px] leading-relaxed text-[#9ca3af]">Create listings for buyers.</p>
              </div>

              <div className="rounded-2xl border border-[#e5e7eb] bg-white p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1f5fb] text-[#0b1e5b]">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </div>
                <p className="mt-2.5 text-[11px] font-bold text-[#111111]">Seller profile</p>
                <p className="mt-1 text-[9px] leading-relaxed text-[#9ca3af]">Build buyer trust.</p>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={onStartVerification}
              className="group flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0b1e5b] px-5 py-3.5 text-xs font-bold text-white shadow-[0_10px_25px_rgba(11,30,91,0.18)] transition-all duration-200 hover:bg-[#09184a] hover:shadow-[0_14px_30px_rgba(11,30,91,0.24)] active:scale-[0.99]"
            >
              Start seller verification
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 transition-transform duration-200 group-hover:translate-x-0.5">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="mt-2.5 w-full rounded-2xl px-5 py-3 text-xs font-semibold text-[#6b7280] transition hover:bg-[#f8fafc] hover:text-[#111111]"
            >
              Maybe later
            </button>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-center">
            <svg className="h-3 w-3 text-[#9ca3af]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
            </svg>
            <span className="text-[9px] font-medium text-[#9ca3af]">
              Verification helps keep the AccMarket marketplace trusted.
            </span>
          </div>
        </div>

        <div className="h-[env(safe-area-inset-bottom)] bg-white sm:hidden" />
      </div>
    </div>
  );
}

export default function MyListingsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [listings, setListings] = useState<ListingItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const navProfile = profile;
  const hasUnread = unreadCount > 0;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [notice, setNotice] = useState<Notice | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteIds, setDeleteIds] = useState<string[]>([]);

  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggered = useRef(false);

  const isSeller =
    profile?.role === "seller" || profile?.role === "admin";

  const [sellerModalOpen, setSellerModalOpen] = useState(false);

    const stopLongPress = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopLongPress();
  }, [stopLongPress]);

  const loadData = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          router.replace("/login");
          return;
        }

        const [profileResult, notificationResult] = await Promise.all([
          supabase
            .from("profiles")
            .select(
              "id, username, email, role, kyc_status, avatar_url, trust_score, is_active"
            )
            .eq("id", user.id)
            .maybeSingle(),

          supabase
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id)
            .eq("is_read", false),
        ]);

        if (profileResult.error) throw profileResult.error;

        const currentProfile = profileResult.data as UserProfile | null;

        setProfile(
          currentProfile || {
            id: user.id,
            username: user.user_metadata?.username || null,
            email: user.email || null,
            role: null,
          }
        );

        setUnreadCount(notificationResult.count || 0);

        if (
          currentProfile?.role !== "seller" &&
          currentProfile?.role !== "admin"
        ) {
          setListings([]);
          return;
        }

        const { data, error } = await supabase
          .from("listings")
          .select(
            "id, platform, account_username, profile_link, account_age, account_region, description, price, currency, preview_image_url, status, created_at"
          )
          .eq("seller_id", user.id)
          .order("created_at", { ascending: false });

        if (error) throw error;

        setListings((data || []) as ListingItem[]);
      } catch (error) {
        console.error("Failed to load seller listings:", error);

        setNotice({
          type: "error",
          message: "We couldn't load your listings. Please try again.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router, supabase]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredListings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = listings.filter((listing) => {
      const matchesSearch =
        !query ||
        [
          listing.account_username,
          listing.platform,
          listing.description,
          listing.account_region,
          listing.account_age,
        ].some((value) => (value || "").toLowerCase().includes(query));

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "pending" && isReviewStatus(listing.status)) ||
        (statusFilter !== "pending" &&
          listing.status.toLowerCase() === statusFilter);

      return matchesSearch && matchesStatus;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            new Date(a.created_at).getTime() -
            new Date(b.created_at).getTime()
          );

        case "price_low":
          return Number(a.price) - Number(b.price);

        case "price_high":
          return Number(b.price) - Number(a.price);

        case "newest":
        default:
          return (
            new Date(b.created_at).getTime() -
            new Date(a.created_at).getTime()
          );
      }
    });
  }, [listings, searchQuery, statusFilter, sortBy]);

  const stats = useMemo(() => {
    return {
      total: listings.length,
      approved: listings.filter(
        (item) => item.status.toLowerCase() === "approved"
      ).length,
      pending: listings.filter((item) => isReviewStatus(item.status)).length,
      sold: listings.filter(
        (item) => item.status.toLowerCase() === "sold"
      ).length,
    };
  }, [listings]);

  const allVisibleSelected =
    filteredListings.length > 0 &&
    filteredListings.every((listing) => selectedIds.includes(listing.id));

  const toggleSelection = (id: string) => {
    setSelectionMode(true);

    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((selectedId) => selectedId !== id)
        : [...previous, id]
    );
  };

  const toggleSelectAll = () => {
    const visibleIds = filteredListings.map((item) => item.id);

    if (allVisibleSelected) {
      setSelectedIds((previous) =>
        previous.filter((id) => !visibleIds.includes(id))
      );
      return;
    }

    setSelectedIds((previous) =>
      Array.from(new Set([...previous, ...visibleIds]))
    );
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds([]);
    stopLongPress();
  };

  const handlePointerDown = (
    event: React.PointerEvent,
    listingId: string
  ) => {
    if (event.pointerType === "mouse") return;

    longPressTriggered.current = false;
    stopLongPress();

    longPressTimer.current = setTimeout(() => {
      longPressTriggered.current = true;
      setSelectionMode(true);

      setSelectedIds((previous) =>
        previous.includes(listingId) ? previous : [...previous, listingId]
      );
    }, 600);
  };

  const openDeleteModal = (ids: string[]) => {
    if (ids.length === 0) return;

    setDeleteIds(ids);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteIds.length || deleting) return;

    setDeleting(true);
    setNotice(null);

    try {
      const response = await fetch("/api/listings/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ids: deleteIds }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ||
            result?.message ||
            "We couldn't delete the selected listings."
        );
      }

      setListings((previous) =>
        previous.filter((item) => !deleteIds.includes(item.id))
      );

      setSelectedIds((previous) =>
        previous.filter((id) => !deleteIds.includes(id))
      );

      setDeleteModalOpen(false);
      setDeleteIds([]);
      setSelectionMode(false);

      setNotice({
        type: "success",
        message:
          deleteIds.length === 1
            ? "Your listing was deleted successfully."
            : `${deleteIds.length} listings were deleted successfully.`,
      });
    } catch (error) {
      console.error("Listing deletion failed:", error);

      setNotice({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Something went wrong while deleting your listings.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const handleListAccountClick = () => {
    const isSellerRole =
      profile?.role?.toLowerCase() === "seller" ||
      profile?.role?.toLowerCase() === "admin";

    if (isSellerRole) {
      router.push("/dashboard/sell");
    } else {
      setSellerModalOpen(true);
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setSortBy("newest");
  };

  if (loading) {
    return (
      <div className="accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111]">
        <DesktopSidebar
          profile={navProfile}
          hasUnread={hasUnread}
          onSignOut={handleSignOut}
          onListAccountClick={handleListAccountClick}
        />

        <div className="lg:pl-[260px]">
          <DesktopHeader
            profile={navProfile}
            hasUnread={hasUnread}
            sectionLabel="Listings"
            pageTitle="My listing"
          />

    <MobileHeader setMobileMenuOpen={setMobileMenuOpen} />

          <main className="mx-auto max-w-[1500px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
            <div className="mb-8">
              <div className="mb-3 h-3 w-28 animate-pulse rounded bg-gray-200" />
              <div className="h-8 w-56 animate-pulse rounded-lg bg-gray-200" />
              <div className="mt-3 h-4 w-72 max-w-full animate-pulse rounded bg-gray-100" />
            </div>

            <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="h-28 animate-pulse rounded-2xl border border-gray-100 bg-white"
                />
              ))}
            </div>

            <ListingSkeleton />
          </main>
        </div>

        <MobileMenuDrawer
          isOpen={mobileMenuOpen}
          setIsOpen={setMobileMenuOpen}
          profile={profile}
          hasUnread={hasUnread}
          onSignOut={handleSignOut}
          onListAccountClick={handleListAccountClick}
        />

        <BottomNav hasUnread={hasUnread} />
      </div>
    );
  }

  return (
    <div className="accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111]">
      <DesktopSidebar
        profile={navProfile}
        hasUnread={hasUnread}
        onSignOut={handleSignOut}
        onListAccountClick={handleListAccountClick}
      />

      <div className="lg:pl-[260px]">
        <DesktopHeader
          profile={navProfile}
          hasUnread={hasUnread}
          sectionLabel="Listings"
          pageTitle="My listing"
        />

        <MobileHeader setMobileMenuOpen={setMobileMenuOpen} />

        <main className="mx-auto max-w-[1500px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-9">
          {/* Page heading */}
          <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-gray-500">
                <Icon name="store" size={15} />
                Seller workspace
              </div>

              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                My listings
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-gray-500 sm:text-base">
                Manage your account listings, monitor their status, and
                keep your marketplace inventory organised.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void loadData(true)}
                disabled={refreshing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 transition hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Icon
                  name="refresh"
                  size={16}
                  className={refreshing ? "animate-spin" : ""}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={handleListAccountClick}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 active:scale-[0.98]"
                style={{ background: BRAND.blue }}
              >
                <Icon name="plus" size={18} />
                List an account
              </button>
            </div>
          </div>

          {notice && (
            <div className="mb-6">
              <NoticeBanner notice={notice} onClose={() => setNotice(null)} />
            </div>
          )}

          {!isSeller ? (
            <section className="overflow-hidden rounded-3xl border border-gray-200 bg-white">
              <div className="grid lg:grid-cols-[1fr_0.85fr]">
                <div className="p-7 sm:p-10 lg:p-12">
                  <div
                    className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl"
                    style={{
                      background: "#eef2ff",
                      color: BRAND.blue,
                    }}
                  >
                    <Icon name="store" size={26} />
                  </div>

                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                    Start selling on AccMarket
                  </h2>

                  <p className="mt-4 max-w-lg text-sm leading-7 text-gray-500 sm:text-base">
                    Upgrade your account to access seller features,
                    create listings, and manage your marketplace
                    inventory.
                  </p>

                  <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                    <Link
                      href="/dashboard/sell/upgrade"
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition hover:opacity-90"
                      style={{ background: BRAND.blue }}
                    >
                      Become a seller
                      <Icon name="arrow" size={17} />
                    </Link>

                    <Link
                      href="/dashboard"
                      className="inline-flex h-12 items-center justify-center rounded-xl border border-gray-200 px-5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                    >
                      Back to dashboard
                    </Link>
                  </div>
                </div>

                <div
                  className="flex flex-col justify-center border-t border-gray-100 p-7 sm:p-10 lg:border-l lg:border-t-0"
                  style={{
                    background:
                      "linear-gradient(135deg, #f8faff 0%, #eef2ff 100%)",
                  }}
                >
                  <div className="space-y-5">
                    {[
                      {
                        title: "Manage your inventory",
                        description:
                          "Keep your listings organised in one place.",
                      },
                      {
                        title: "Track listing status",
                        description:
                          "Know when your listings are awaiting review or approved.",
                      },
                      {
                        title: "Build buyer confidence",
                        description:
                          "Maintain accurate listing information and follow marketplace requirements.",
                      },
                    ].map((item, index) => (
                      <div key={item.title} className="flex gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white"
                          style={{ color: BRAND.blue }}
                        >
                          {index === 0 ? (
                            <Icon name="layers" size={18} />
                          ) : index === 1 ? (
                            <Icon name="clock" size={18} />
                          ) : (
                            <Icon name="shield" size={18} />
                          )}
                        </div>

                        <div>
                          <h3 className="text-sm font-bold">{item.title}</h3>
                          <p className="mt-1 text-sm leading-6 text-gray-500">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <>
              {/* Statistics */}
              <section
                aria-label="Listing statistics"
                className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4"
              >
                {[
                  {
                    label: "Total listings",
                    value: stats.total,
                    icon: "layers" as const,
                    isDark: true,
                    tint: "rgba(255, 255, 255, 0.1)",
                    color: "#ffffff",
                    helper: "All your listings",
                  },
                  {
                    label: "Approved",
                    value: stats.approved,
                    icon: "check-circle" as const,
                    isDark: false,
                    tint: "#f0fdf4",
                    color: "#15803d",
                    helper: "Approved for sale",
                  },
                  {
                    label: "Awaiting action",
                    value: stats.pending,
                    icon: "clock" as const,
                    isDark: false,
                    tint: "#fffbeb",
                    color: "#b45309",
                    helper: "Drafts and reviews",
                  },
                  {
                    label: "Sold",
                    value: stats.sold,
                    icon: "wallet" as const,
                    isDark: false,
                    tint: "#f0fdf4",
                    color: "#15803d",
                    helper: "Completed sales",
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`rounded-2xl border p-4 transition sm:p-5 ${
                      stat.isDark
                        ? "border-[#0b1e5b] bg-[#0b1e5b] text-white shadow-md"
                        : "border-gray-200 bg-white text-gray-900 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium sm:text-sm ${
                            stat.isDark ? "text-blue-200" : "text-gray-500"
                          }`}
                        >
                          {stat.label}
                        </p>

                        <p className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                          {stat.value}
                        </p>
                      </div>

                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{
                          background: stat.tint,
                          color: stat.color,
                        }}
                      >
                        <Icon name={stat.icon} size={19} />
                      </div>
                    </div>

                    <p
                      className={`mt-3 text-xs ${
                        stat.isDark ? "text-blue-200/80" : "text-gray-400"
                      }`}
                    >
                      {stat.helper}
                    </p>
                  </div>
                ))}
              </section>

              {/* Search and filters */}
              <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Icon
                      name="search"
                      size={19}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search username, platform, description..."
                      aria-label="Search listings"
                      className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 pl-11 pr-4 text-sm outline-none transition placeholder:text-gray-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:flex">
                    <div className="relative">
                      <Icon
                        name="filter"
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                      />

                      <select
                        value={statusFilter}
                        onChange={(event) =>
                          setStatusFilter(event.target.value)
                        }
                        aria-label="Filter by status"
                        className="h-12 w-full appearance-none rounded-xl border border-gray-200 bg-white pl-9 pr-9 text-sm font-medium text-gray-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-50 sm:w-48"
                      >
                        <option value="all">All statuses</option>
                        <option value="pending_verification">
                          Pending verification
                        </option>
                        <option value="under_review">Under review</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                        <option value="sold">Sold</option>
                        <option value="suspended">Suspended</option>
                        <option value="in-escrow">In escrow</option>
                      </select>

                      <Icon
                        name="chevron"
                        size={15}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                    </div>

      <div className="relative">
                      <Icon
                        name="sort"
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                      />

                      <select
                        value={sortBy}
                        onChange={(event) => setSortBy(event.target.value)}
                        aria-label="Sort listings"
                        className="h-12 w-full appearance-none rounded-xl border border-gray-200 bg-white pl-9 pr-9 text-sm font-medium text-gray-700 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-50 sm:w-44"
                      >
                        <option value="newest">Newest first</option>
                        <option value="oldest">Oldest first</option>
                        <option value="price_low">Price: low to high</option>
                        <option value="price_high">Price: high to low</option>
                      </select>

                      <Icon
                        name="chevron"
                        size={15}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                  <p className="text-xs text-gray-500 sm:text-sm">
                    Showing{" "}
                    <span className="font-semibold text-gray-800">
                      {filteredListings.length}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-gray-800">
                      {listings.length}
                    </span>{" "}
                    listings
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    {(searchQuery ||
                      statusFilter !== "all" ||
                      sortBy !== "newest") && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="text-xs font-semibold text-gray-500 transition hover:text-gray-900"
                      >
                        Reset filters
                      </button>
                    )}

                    {selectionMode ? (
                      <>
                        <button
                          type="button"
                          onClick={toggleSelectAll}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 transition hover:text-gray-900 sm:text-sm"
                        >
                          <Icon name="select" size={16} />
                          {allVisibleSelected
                            ? "Deselect visible"
                            : "Select visible"}
                        </button>

                        <button
                          type="button"
                          onClick={exitSelectionMode}
                          className="text-xs font-semibold text-gray-500 transition hover:text-gray-900 sm:text-sm"
                        >
                          Cancel selection
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectionMode(true)}
                        disabled={filteredListings.length === 0}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
                        style={{ color: BRAND.blue }}
                      >
                        <Icon name="select" size={16} />
                        Select listings
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Bulk action bar */}
              {selectionMode && (
                <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-bold text-blue-950">
                      {selectedIds.length} selected
                    </p>
                    <p className="mt-1 text-xs leading-5 text-blue-700">
                      Select the listings you want to remove.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={() => openDeleteModal(selectedIds)}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icon name="trash" size={16} />
                    Delete selected
                  </button>
                </div>
              )}

              {/* Listings */}
              {filteredListings.length === 0 ? (
                <section className="rounded-3xl border border-gray-200 bg-white px-5 py-16 text-center sm:px-10">
                  <div
                    className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
                    style={{
                      background: "#eef2ff",
                      color: BRAND.blue,
                    }}
                  >
                    <Icon
                      name={listings.length === 0 ? "store" : "search"}
                      size={29}
                    />
                  </div>

                  <h2 className="mt-5 text-lg font-bold sm:text-xl">
                    {listings.length === 0
                      ? "Your listings start here"
                      : "No listings found"}
                  </h2>

                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
                    {listings.length === 0
                      ? "You haven't created any listings yet. Add your first account to get started."
                      : "Try a different search term or change your filters to find what you're looking for."}
                  </p>

                  {listings.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleListAccountClick}
                      className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition hover:opacity-90"
                      style={{ background: BRAND.blue }}
                    >
                      <Icon name="plus" size={17} />
                      Create your first listing
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-6 inline-flex h-10 items-center justify-center rounded-xl border border-gray-200 px-4 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                    >
                      Clear filters
                    </button>
                  )}
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 2xl:grid-cols-3">
                  {filteredListings.map((listing) => {
                    const status = getStatusMeta(listing.status);
                    const selected = selectedIds.includes(listing.id);

                    return (
                      <article
                        key={listing.id}
                        onPointerDown={(event) =>
                          handlePointerDown(event, listing.id)
                        }
                        onPointerUp={stopLongPress}
                        onPointerLeave={stopLongPress}
                        onPointerCancel={stopLongPress}
                        className={`group relative overflow-hidden rounded-2xl border bg-white transition duration-200 ${
                          selected
                            ? "border-blue-400 ring-2 ring-blue-100"
                            : "border-gray-200 hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-lg hover:shadow-gray-200/50"
                        }`}
                      >
                        {/* Listing image */}
                        <div className="relative aspect-[16/9] overflow-hidden bg-gray-100">
                          {listing.preview_image_url ? (
                            <Image
                              src={listing.preview_image_url}
                              alt={`${getPlatformLabel(
                                listing.platform
                              )} account listing`}
                              fill
                              unoptimized
                              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                              className="object-cover transition duration-500 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <div
                                className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-xl font-bold shadow-sm"
                                style={{ color: BRAND.blue }}
                              >
                                {getInitials(getPlatformLabel(listing.platform))}
                              </div>
                            </div>
                          )}

                          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10" />

                          <div className="absolute left-4 top-4">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/95 p-2 shadow-md backdrop-blur">
                              <Image
                                src={getPlatformLogoPath(listing.platform)}
                                alt={getPlatformLabel(listing.platform)}
                                width={20}
                                height={20}
                                className="h-5 w-5 object-contain"
                              />
                            </div>
                          </div>

                          <div className="absolute right-4 top-4">
                            <span
                              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold shadow-sm"
                              style={{
                                background: status.background,
                                color: status.color,
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ background: status.dot }}
                              />
                              {status.label}
                            </span>
                          </div>

                          {selectionMode && (
                            <button
                              type="button"
                              aria-label={
                                selected ? "Deselect listing" : "Select listing"
                              }
                              aria-pressed={selected}
                              onClick={() => toggleSelection(listing.id)}
                              className={`absolute bottom-4 left-4 flex h-7 w-7 items-center justify-center rounded-lg border shadow-sm transition ${
                                selected
                                  ? "border-blue-700 bg-blue-700 text-white"
                                  : "border-gray-300 bg-white text-transparent hover:border-blue-400"
                              }`}
                            >
                              <Icon name="check" size={17} />
                            </button>
                          )}

                          {!selectionMode && (
                            <button
                              type="button"
                              aria-label={`Select ${
                                listing.account_username || "listing"
                              }`}
                              title="Select listing"
                              onClick={() => toggleSelection(listing.id)}
                              className="absolute bottom-4 left-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/60 bg-white/90 text-gray-700 opacity-100 shadow-sm transition hover:bg-white sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Icon name="select" size={17} />
                            </button>
                          )}
                        </div>

                        {/* Listing details */}
                        <div className="p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <h2 className="truncate text-base font-bold text-gray-900">
                                {listing.account_username || "Untitled account"}
                              </h2>

                              <p className="mt-1 text-xs text-gray-500">
                                Listed {formatDate(listing.created_at)}
                              </p>
                            </div>

                            <div className="shrink-0 text-right">
                              <p className="text-base font-bold tracking-tight text-gray-900">
                                {formatPrice(listing.price, listing.currency)}
                              </p>
                              <p className="mt-1 text-[11px] text-gray-400">
                                Asking price
                              </p>
                            </div>
                          </div>

                          <p className="mt-4 line-clamp-2 min-h-10 text-sm leading-5 text-gray-500">
                            {listing.description?.trim() ||
                              "No description has been added to this listing."}
                          </p>

                          <div className="mt-4 flex flex-wrap gap-2">
                            {listing.account_region && (
                              <span className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-600">
                                {listing.account_region}
                              </span>
                            )}

                            {listing.account_age && (
                              <span className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-600">
                                {listing.account_age}
                              </span>
                            )}
                          </div>

                          <div className="mt-5 flex items-center gap-2 border-t border-gray-100 pt-4">
                            {listing.profile_link ? (
                              <a
                                href={listing.profile_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 px-3 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 sm:text-sm"
                              >
                                <Icon name="external" size={15} />
                                View profile
                              </a>
                            ) : (
                              <div className="flex h-10 min-w-0 flex-1 items-center justify-center rounded-xl bg-gray-50 px-3 text-xs font-medium text-gray-400">
                                No profile link
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => openDeleteModal([listing.id])}
                              aria-label={`Delete ${
                                listing.account_username || "listing"
                              }`}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Icon name="trash" size={17} />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Footer note */}
              {listings.length > 0 && (
                <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        background: "#eef2ff",
                        color: BRAND.blue,
                      }}
                    >
                      <Icon name="shield" size={18} />
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        Keep your listings accurate
                      </p>
                      <p className="mt-1 max-w-2xl text-xs leading-5 text-gray-500">
                        Ensure your account details and asking prices are
                        accurate, and follow AccMarket&apos;s listing and
                        security requirements.
                      </p>
                    </div>
                  </div>

                  <Link
                    href="/dashboard/sell"
                    className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold transition hover:opacity-70"
                    style={{ color: BRAND.blue }}
                  >
                    Create listing
                    <Icon name="arrow" size={16} />
                  </Link>
                </div>
              )}
            </>
          )}
        </main>
      </div>

  <MobileMenuDrawer
        isOpen={mobileMenuOpen}
        setIsOpen={setMobileMenuOpen}
        profile={profile}
        hasUnread={hasUnread}
        onSignOut={handleSignOut}
        onListAccountClick={handleListAccountClick}
      />

      <BottomNav hasUnread={hasUnread} />

      {/* Branded delete confirmation modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-gray-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setDeleteModalOpen(false);
              setDeleteIds([]);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-listings-title"
            className="my-auto w-full max-w-sm overflow-hidden rounded-3xl border border-gray-100 bg-white p-7 shadow-2xl transition-all sm:p-8"
          >
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-8 ring-red-50/50">
                <Icon name="trash" size={24} />
              </div>

              <h2
                id="delete-listings-title"
                className="mt-5 text-xl font-bold tracking-tight text-gray-900"
              >
                Delete{" "}
                {deleteIds.length === 1
                  ? "this listing"
                  : `${deleteIds.length} listings`}
                ?
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-gray-500">
                You are about to permanently remove{" "}
                {deleteIds.length === 1
                  ? "this listing"
                  : `these ${deleteIds.length} listings`}{" "}
                from your inventory. This action cannot be undone.
              </p>

              <div className="mt-7 flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white shadow-lg shadow-red-600/20 transition hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {deleting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="trash" size={17} />
                      <span>Yes, delete permanently</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    setDeleteModalOpen(false);
                    setDeleteIds([]);
                  }}
                  className="inline-flex h-12 w-full items-center justify-center rounded-2xl border border-gray-200 bg-white px-5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 hover:text-gray-900 active:scale-[0.98] disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Seller Upgrade Modal */}
      {sellerModalOpen && (
        <SellerUpgradeModal
          profile={profile}
          onClose={() => setSellerModalOpen(false)}
          onStartVerification={() => {
            setSellerModalOpen(false);
            router.push("/dashboard/settings/upgrade-to-seller");
          }}
        />
      )}
    </div>
  );
}