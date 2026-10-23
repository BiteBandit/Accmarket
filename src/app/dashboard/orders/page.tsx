"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { createClient } from "@/lib/supabase/client";

import {
  DesktopSidebar,
  DesktopHeader,
  MobileHeader,
  MobileMenuDrawer,
  BottomNav,
} from "@/components/navigation";

// --- Types ---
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

type Listing = {
  id: string;
  platform: string;
  account_username: string | null;
  preview_image_url: string | null;
  currency: string | null;
};

type OrderItem = {
  id: string;
  status: string;
  amount: number | string;
  created_at: string;
  listing: Listing | null;
};

type Notice = {
  type: "success" | "error" | "info";
  message: string;
};

type OrderStatus =
  | "pending"
  | "paid"
  | "completed"
  | "cancelled"
  | "disputed";

type IconName =
  | "store"
  | "wallet"
  | "download"
  | "check-circle"
  | "clock"
  | "alert"
  | "close"
  | "arrow"
  | "search"
  | "refresh"
  | "shield"
  | "package"
  | "layers"
  | "chevron"
  | "receipt"
  | "calendar"
  | "filter"
  | "external"
  | "lock"
  | "shopping-bag"
  | "search-empty";

const STATUS_META: Record<
  OrderStatus,
  {
    label: string;
    color: string;
    background: string;
    dot: string;
  }
> = {
  pending: {
    label: "Pending payment",
    color: "#92400e",
    background: "#fffbeb",
    dot: "#f59e0b",
  },
  paid: {
    label: "Processing",
    color: "#1d4ed8",
    background: "#eff6ff",
    dot: "#3b82f6",
  },
  completed: {
    label: "Completed",
    color: "#166534",
    background: "#f0fdf4",
    dot: "#22c55e",
  },
  cancelled: {
    label: "Cancelled",
    color: "#991b1b",
    background: "#fef2f2",
    dot: "#ef4444",
  },
  disputed: {
    label: "Disputed",
    color: "#9a3412",
    background: "#fff7ed",
    dot: "#f97316",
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

// --- Helper Components ---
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

  const paths: Record<IconName, ReactNode> = {
    store: (
      <>
        <path d="M3 9.5 4.5 4h15L21 9.5" />
        <path d="M5 10v10h14V10" />
        <path d="M9 20v-6h6v6" />
        <path d="M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="2" />
        <path d="M3 9h18" />
        <path d="M16 14h.01" />
      </>
    ),
    download: (
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="m7 10 5 5 5-5" />
        <path d="M12 15V3" />
      </>
    ),
    "check-circle": (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    alert: (
      <>
        <path d="m12 3 10 18H2L12 3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </>
    ),
    close: <path d="m18 6-12 12M6 6l12 12" />,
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
    refresh: (
      <>
        <path d="M20 7v5h-5" />
        <path d="M4 17v-5h5" />
        <path d="M5.5 9A7 7 0 0 1 18 6l2 6" />
        <path d="M18.5 15A7 7 0 0 1 6 18l-2-6" />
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
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5" />
        <path d="m3 16 9 5 9-5" />
      </>
    ),
    chevron: <path d="m7 10 5 5 5-5" />,
    receipt: (
      <>
        <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    filter: <path d="M4 6h16M7 12h10M10 18h4" />,
    external: (
      <>
        <path d="M14 4h6v6" />
        <path d="m20 4-9 9" />
        <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 1 1 8 0v3" />
        <path d="M12 14v3" />
      </>
    ),
    "shopping-bag": (
      <>
        <path d="M5 8h14l1 13H4L5 8Z" />
        <path d="M9 9V6a3 3 0 0 1 6 0v3" />
      </>
    ),
    "search-empty": (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.5 15.5 4 4" />
        <path d="M8 10.5h5" />
      </>
    ),
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function getPlatformLabel(platform: string) {
  const normalized = (platform || "other").toLowerCase();
  return (
    PLATFORM_LABELS[normalized] ||
    normalized.charAt(0).toUpperCase() + normalized.slice(1)
  );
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

function getStatusMeta(status: string) {
  const normalized = (status || "").toLowerCase() as OrderStatus;
  return (
    STATUS_META[normalized] || {
      label: status.replace(/_/g, " ") || "Unknown",
      color: "#475569",
      background: "#f1f5f9",
      dot: "#64748b",
    }
  );
}

function StatCard({
  title,
  value,
  subtitle,
  icon,
  iconBackground,
  iconColor,
  dark = false,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: IconName;
  iconBackground: string;
  iconColor: string;
  dark?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 transition duration-200 hover:-translate-y-0.5 ${
        dark
          ? "border-[#0b1e5b] bg-[#0b1e5b] text-white shadow-[0_8px_30px_rgba(11,30,91,0.2)] hover:shadow-[0_12px_36px_rgba(11,30,91,0.28)]"
          : "border-gray-200/80 bg-white text-gray-950 shadow-[0_2px_10px_rgba(17,17,17,0.02)] hover:shadow-[0_8px_24px_rgba(17,17,17,0.05)]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={`text-sm font-medium ${
              dark ? "text-blue-200" : "text-gray-500"
            }`}
          >
            {title}
          </p>
          <p
            className={`mt-3 truncate text-2xl font-bold tracking-tight ${
              dark ? "text-white" : "text-gray-950"
            }`}
          >
            {value}
          </p>
          <p
            className={`mt-1.5 text-xs ${
              dark ? "text-blue-200/80" : "text-gray-400"
            }`}
          >
            {subtitle}
          </p>
        </div>

        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: dark ? "rgba(255, 255, 255, 0.15)" : iconBackground,
            color: dark ? "#ffffff" : iconColor,
          }}
        >
          <Icon name={icon} size={20} />
        </div>
      </div>
    </div>
  );
}

// --- Seller Upgrade Modal Component ---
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
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>

        <div className="relative px-6 pb-7 pt-8 sm:px-8 sm:pb-8 sm:pt-9">
          <div className="mx-auto flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-[#d7e1ef] bg-[#f1f5fb] text-[#0b1e5b] shadow-[0_8px_25px_rgba(11,30,91,0.08)]">
            <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></svg>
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
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></svg>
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
                <svg className="h-3 w-3 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>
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
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/></svg>
                </div>
                <p className="mt-2.5 text-[11px] font-bold text-[#111111]">Secure escrow</p>
                <p className="mt-1 text-[9px] leading-relaxed text-[#9ca3af]">Trade through protected escrow.</p>
              </div>

              <div className="rounded-2xl border border-[#e5e7eb] bg-white p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1f5fb] text-[#0b1e5b]">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                </div>
                <p className="mt-2.5 text-[11px] font-bold text-[#111111]">List accounts</p>
                <p className="mt-1 text-[9px] leading-relaxed text-[#9ca3af]">Create listings for buyers.</p>
              </div>

              <div className="rounded-2xl border border-[#e5e7eb] bg-white p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1f5fb] text-[#0b1e5b]">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>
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
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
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
            <svg className="h-3 w-3 text-[#9ca3af]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/></svg>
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

// --- Main Page Component ---
export default function OrdersPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const navProfile = profile;
  const hasUnread = unreadCount > 0;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [dropdownOpenOrderId, setDropdownOpenOrderId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);

  // Check seller access before opening the list account page
  const handleListAccountClick = useCallback(() => {
    const isSeller =
      profile?.role?.toLowerCase() === "seller" ||
      profile?.role?.toLowerCase() === "admin";

    if (isSeller) {
      router.push("/dashboard/sell");
    } else {
      setSellerModalOpen(true);
    }
  }, [profile, router]);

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

        if (authError || !user) {
          router.replace("/login");
          return;
        }

        const [profileResult, notificationResult, ordersResult] =
          await Promise.all([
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

                        supabase
              .from("orders")
              .select(
                `
                id,
                status,
                amount,
                created_at,
                listing_id,
                listings:listings!orders_listing_id_fkey (
                  id,
                  platform,
                  account_username,
                  preview_image_url,
                  currency
                )
              `
              )
              .eq("buyer_id", user.id)
              .order("created_at", { ascending: false }),
          ]);

        if (profileResult.error) throw profileResult.error;
        if (ordersResult.error) throw ordersResult.error;

        setProfile(
          profileResult.data || {
            id: user.id,
            username: user.user_metadata?.username || null,
            email: user.email || null,
            role: null,
          }
        );

        setUnreadCount(notificationResult.count || 0);

                const formattedOrders: OrderItem[] = (
          ordersResult.data || []
        ).map((order: any) => {
          // Check both the standard key and the aliased key returned by Supabase
          const rawListing = order.listings || order["listings!orders_listing_id_fkey"];
          const joinedListing = Array.isArray(rawListing)
            ? rawListing[0]
            : rawListing;

          return {
            id: order.id,
            status: order.status || "pending",
            amount: order.amount,
            created_at: order.created_at,
            listing: joinedListing
              ? {
                  id: joinedListing.id,
                  platform: joinedListing.platform || "other",
                  account_username: joinedListing.account_username || null,
                  preview_image_url:
                    joinedListing.preview_image_url || null,
                  currency: joinedListing.currency || "NGN",
                }
              : null,
          };
        });

        setOrders(formattedOrders);

        if (showRefreshIndicator) {
          setNotice({
            type: "success",
            message: "Your orders have been refreshed.",
          });
        }
      } catch (error) {
        console.error("Failed to load orders:", error);
        setNotice({
          type: "error",
          message: "We couldn't load your orders. Please try again.",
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

  const stats = useMemo(() => {
    const completed = orders.filter(
      (order) => order.status.toLowerCase() === "completed"
    );
    const processing = orders.filter((order) =>
      ["paid", "processing"].includes(order.status.toLowerCase())
    );
    const totalSpent = completed.reduce(
      (total, order) => total + Number(order.amount || 0),
      0
    );

    return {
      total: orders.length,
      completed: completed.length,
      processing: processing.length,
      totalSpent,
    };
  }, [orders]);

  const filterCounts = useMemo(
    () => ({
      all: orders.length,
      pending: orders.filter(
        (order) => order.status.toLowerCase() === "pending"
      ).length,
      paid: orders.filter((order) =>
        ["paid", "processing"].includes(order.status.toLowerCase())
      ).length,
      completed: orders.filter(
        (order) => order.status.toLowerCase() === "completed"
      ).length,
      disputed: orders.filter(
        (order) => order.status.toLowerCase() === "disputed"
      ).length,
      cancelled: orders.filter(
        (order) => order.status.toLowerCase() === "cancelled"
      ).length,
    }),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return orders.filter((order) => {
      const platform = order.listing?.platform || "";
      const username = order.listing?.account_username || "";

      const matchesSearch =
        !query ||
        platform.toLowerCase().includes(query) ||
        username.toLowerCase().includes(query) ||
        order.id.toLowerCase().includes(query);

      const status = order.status.toLowerCase();
      const matchesFilter =
        activeFilter === "all" ||
        (activeFilter === "paid" &&
          ["paid", "processing"].includes(status)) ||
        status === activeFilter;

      return matchesSearch && matchesFilter;
    });
  }, [orders, searchQuery, activeFilter]);

  const handleDownloadVault = async (
    order: OrderItem,
    format: "html" | "txt"
  ) => {
    const listingId = order.listing?.id;
    setDropdownOpenOrderId(null);

    if (!listingId) {
      alert("Unable to identify the listing for this order. Please refresh.");
      return;
    }

    try {
      setDownloadingOrderId(order.id);

      const response = await fetch("/api/orders/vault-download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ listingId, format }),
      });

      const data = await response.json();

      if (!response.ok || !data.success || typeof data.credentials !== "string") {
        throw new Error(data.error || "Failed to download credentials.");
      }

      const mimeType =
        format === "html"
          ? "text/html;charset=utf-8"
          : "text/plain;charset=utf-8";
      const fileExtension = format === "html" ? "html" : "txt";
      const shortOrderId = order.id.slice(0, 8).toUpperCase();

      const blob = new Blob([data.credentials], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `accmarket-${shortOrderId}.${fileExtension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Vault download error:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Something went wrong while downloading your credentials."
      );
    } finally {
      setDownloadingOrderId(null);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  const filters = [
    { id: "all", label: "All orders", count: filterCounts.all },
    { id: "pending", label: "Pending", count: filterCounts.pending },
    { id: "paid", label: "Processing", count: filterCounts.paid },
    { id: "completed", label: "Completed", count: filterCounts.completed },
    { id: "disputed", label: "Disputed", count: filterCounts.disputed },
    { id: "cancelled", label: "Cancelled", count: filterCounts.cancelled },
  ];

  const navigation = (
    <>
      <DesktopSidebar
        profile={navProfile}
        hasUnread={hasUnread}
        onSignOut={handleSignOut}
        onListAccountClick={handleListAccountClick}
      />

      <MobileHeader profile={profile} setMobileMenuOpen={setMobileMenuOpen} />

      <MobileMenuDrawer
        isOpen={mobileMenuOpen}
        setIsOpen={setMobileMenuOpen}
        profile={profile}
        hasUnread={unreadCount > 0}
        onSignOut={handleSignOut}
        onListAccountClick={handleListAccountClick}
      />

      <BottomNav unreadCount={unreadCount} hasUnread={hasUnread} />

    </>
  );

  if (loading) {
    return (
      <div className="accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111]">
        {navigation}

        <div className="lg:pl-[260px]">
          <DesktopHeader
            profile={navProfile}
            hasUnread={hasUnread}
            sectionLabel="Orders"
            pageTitle="My Orders"
          />

          <main className="mx-auto max-w-[1500px] px-4 pb-12 pt-8 sm:px-6 lg:px-8 lg:pt-10">
            <div className="animate-pulse">
              <div className="mb-3 h-3 w-32 rounded bg-gray-200" />
              <div className="h-9 w-64 max-w-full rounded-lg bg-gray-200" />
              <div className="mt-3 h-4 w-80 max-w-full rounded bg-gray-100" />

              <div className="mt-9 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-32 rounded-2xl border border-gray-200 bg-white"
                  />
                ))}
              </div>

              <div className="mt-8 h-14 rounded-2xl bg-gray-100" />

              <div className="mt-5 space-y-4">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-36 rounded-2xl border border-gray-200 bg-white"
                  />
                ))}
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111]">
      {navigation}

      <div className="lg:pl-[260px]">
        <DesktopHeader
          profile={navProfile}
          hasUnread={hasUnread}
          sectionLabel="Orders"
          pageTitle="My orders"
        />

        <main className="mx-auto max-w-[1500px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-10">
          {/* Page heading */}
          <section className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#0b1e5b]">
                <Icon name="shopping-bag" size={14} />
                Buyer workspace
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-gray-950 sm:text-3xl lg:text-[34px]">
                My orders
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-gray-500 sm:text-base">
                Track your purchases, follow order progress, and access your
                released delivery packages.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void loadData(true)}
                disabled={refreshing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 shadow-sm transition hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Icon
                  name="refresh"
                  size={16}
                  className={refreshing ? "animate-spin" : ""}
                />
                {refreshing ? "Refreshing..." : "Refresh"}
              </button>

              <Link
                href="/dashboard"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0b1e5b] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#132b76] active:scale-[0.98]"
              >
                <Icon name="store" size={16} />
                Marketplace
                <Icon name="arrow" size={15} />
              </Link>
            </div>
          </section>

          {/* Notice */}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="mb-6 flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm"
              style={{
                backgroundColor:
                  notice.type === "success"
                    ? "#f0fdf4"
                    : notice.type === "error"
                    ? "#fef2f2"
                    : "#eff6ff",
                borderColor:
                  notice.type === "success"
                    ? "#bbf7d0"
                    : notice.type === "error"
                    ? "#fecaca"
                    : "#bfdbfe",
                color:
                  notice.type === "success"
                    ? "#166534"
                    : notice.type === "error"
                    ? "#991b1b"
                    : "#1d4ed8",
              }}
            >
              <span className="mt-0.5 shrink-0">
                <Icon
                  name={
                    notice.type === "success"
                      ? "check-circle"
                      : notice.type === "error"
                      ? "alert"
                      : "clock"
                  }
                  size={18}
                />
              </span>

              <p className="flex-1 leading-6">{notice.message}</p>

              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setNotice(null)}
                className="rounded-lg p-1 transition hover:bg-black/5"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}

  {/* Overview statistics */}
          <section
            aria-label="Order statistics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <StatCard
              title="Total orders"
              value={stats.total.toLocaleString("en-NG")}
              subtitle="All your marketplace purchases"
              icon="receipt"
              iconBackground="#eff6ff"
              iconColor="#1d4ed8"
            />

            <StatCard
              title="Completed"
              value={stats.completed.toLocaleString("en-NG")}
              subtitle="Successfully completed orders"
              icon="check-circle"
              iconBackground="#f0fdf4"
              iconColor="#15803d"
            />

            <StatCard
              title="Processing"
              value={stats.processing.toLocaleString("en-NG")}
              subtitle="Orders still being processed"
              icon="clock"
              iconBackground="#fffbeb"
              iconColor="#b45309"
            />

            <StatCard
              title="Completed spending"
              value={formatPrice(stats.totalSpent, "NGN")}
              subtitle="Total value of completed orders"
              icon="wallet"
              iconBackground="#f5f3ff"
              iconColor="#6d28d9"
              dark={true}
            />
          </section>

          {/* Order list header */}
          <section className="mt-10">
            <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-gray-950">
                  Purchase history
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  View and manage your marketplace orders.
                </p>
              </div>

              <div className="inline-flex items-center gap-2 self-start rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-500">
                <Icon name="shield" size={15} className="text-green-600" />
                Secure buyer workspace
              </div>
            </div>

            {/* Search and filters */}
            <div className="rounded-2xl border border-gray-200/90 bg-white p-3 shadow-[0_2px_10px_rgba(17,17,17,0.02)] sm:p-4">
              <div className="relative">
                <Icon
                  name="search"
                  size={18}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search by platform, username or order ID..."
                  aria-label="Search orders"
                  className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50/70 pl-11 pr-4 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <div className="mt-4 flex items-center gap-2">
                <Icon
                  name="filter"
                  size={16}
                  className="shrink-0 text-gray-400"
                />

                <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
                  {filters.map((filter) => {
                    const selected = activeFilter === filter.id;

                    return (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setActiveFilter(filter.id)}
                        aria-pressed={selected}
                        className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
                          selected
                            ? "border-[#0b1e5b] bg-[#0b1e5b] text-white"
                            : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        {filter.label}

                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                            selected
                              ? "bg-white/15 text-white"
                              : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {filter.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Results summary */}
            <div className="flex items-center justify-between gap-3 py-5">
              <p className="text-sm text-gray-500">
                Showing{" "}
                <span className="font-semibold text-gray-900">
                  {filteredOrders.length}
                </span>{" "}
                {filteredOrders.length === 1 ? "order" : "orders"}
              </p>

              {(searchQuery || activeFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setActiveFilter("all");
                  }}
                  className="text-xs font-semibold text-[#0b1e5b] transition hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            {/* Empty state */}
            {filteredOrders.length === 0 ? (
              <div className="rounded-3xl border border-gray-200 bg-white px-5 py-16 text-center shadow-[0_2px_10px_rgba(17,17,17,0.02)] sm:py-20">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-[#0b1e5b]">
                  <Icon
                    name={
                      searchQuery || activeFilter !== "all"
                        ? "search-empty"
                        : "package"
                    }
                    size={28}
                  />
                </div>

                <h3 className="mt-5 text-lg font-bold tracking-tight text-gray-950">
                  {orders.length === 0
                    ? "Your purchase history starts here"
                    : "No matching orders"}
                </h3>

                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
                  {orders.length === 0
                    ? "Explore the AccMarket marketplace to discover accounts. Your purchases will appear here."
                    : "Try another search term or status filter to find the order you're looking for."}
                </p>

                {orders.length === 0 ? (
                  <Link
                    href="/dashboard"
                    className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0b1e5b] px-5 text-sm font-semibold text-white transition hover:bg-[#132b76]"
                  >
                    Explore marketplace
                    <Icon name="arrow" size={16} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setActiveFilter("all");
                    }}
                    className="mt-6 inline-flex h-11 items-center justify-center rounded-xl border border-gray-200 bg-white px-5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              /* Orders */
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const statusMeta = getStatusMeta(order.status);
                  const completed =
                    order.status.toLowerCase() === "completed";
                  const downloading = downloadingOrderId === order.id;

                  const listingTitle = order.listing?.account_username
                    ? `@${order.listing.account_username}`
                    : getPlatformLabel(
                        order.listing?.platform || "Account order"
                      );

                  return (
                    <article
                      key={order.id}
                      className="group rounded-2xl border border-gray-200/90 bg-white shadow-[0_2px_10px_rgba(17,17,17,0.02)] transition duration-200 hover:border-gray-300 hover:shadow-[0_8px_28px_rgba(17,17,17,0.045)]"
                    >
                      <div className="p-4 sm:p-5 lg:p-6">
                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-start gap-4">
                            <div className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-gray-100 bg-gray-50 sm:h-[76px] sm:w-[76px]">
                              {order.listing?.preview_image_url ? (
                                <Image
                                  src={order.listing.preview_image_url}
                                  alt={`${getPlatformLabel(
                                    order.listing.platform
                                  )} account preview`}
                                  fill
                                  unoptimized
                                  sizes="76px"
                                  className="object-cover transition duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <Icon
                                  name="store"
                                  size={26}
                                  className="text-gray-400"
                                />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="break-all text-base font-bold text-gray-950 sm:text-[17px]">
                                  {listingTitle}
                                </h3>

                                <span
                                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                                  style={{
                                    background: statusMeta.background,
                                    color: statusMeta.color,
                                  }}
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{
                                      background: statusMeta.dot,
                                    }}
                                  />
                                  {statusMeta.label}
                                </span>
                              </div>

                              <p className="mt-1.5 text-sm text-gray-500">
                                {getPlatformLabel(
                                  order.listing?.platform || "other"
                                )}
                              </p>

                              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-gray-400">
                                <span className="inline-flex items-center gap-1.5">
                                  <Icon name="calendar" size={13} />
                                  {formatDate(order.created_at)}
                                </span>

                                <span className="hidden h-1 w-1 rounded-full bg-gray-300 sm:block" />

                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                  <Icon name="receipt" size={13} />
                                  <span>Order</span>
                                  <span className="font-mono text-gray-500">
                                    {order.id.slice(0, 8).toUpperCase()}
                                  </span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col gap-4 border-t border-gray-100 pt-4 sm:min-w-[230px] sm:items-end sm:border-0 sm:pt-0">
                            <div className="flex items-center justify-between gap-4 sm:block sm:text-right">
                              <p className="text-xs font-medium text-gray-400">
                                Order total
                              </p>

                              <p className="mt-1 text-xl font-bold tracking-tight text-gray-950">
                                {formatPrice(
                                  order.amount,
                                  order.listing?.currency || "NGN"
                                )}
                              </p>
                            </div>

                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setDropdownOpenOrderId(
                                    dropdownOpenOrderId === order.id
                                      ? null
                                      : order.id
                                  )
                                }
                                disabled={!completed || Boolean(downloadingOrderId)}
                                title={
                                  completed
                                    ? "Choose download format"
                                    : "Available after the order is completed"
                                }
                                className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] sm:w-auto ${
                                  completed
                                    ? "bg-[#0b1e5b] text-white shadow-sm hover:bg-[#132b76]"
                                    : "cursor-not-allowed border border-gray-200 bg-gray-50 text-gray-400"
                                } disabled:opacity-70`}
                              >
                                {downloadingOrderId === order.id ? (
                                  <>
                                    <Icon
                                      name="refresh"
                                      size={16}
                                      className="animate-spin"
                                    />
                                    Preparing...
                                  </>
                                ) : completed ? (
                                  <>
                                    <Icon name="download" size={16} />
                                    Download vault
                                    <Icon name="chevron" size={14} />
                                  </>
                                ) : (
                                  <>
                                    <Icon name="lock" size={15} />
                                    Vault unavailable
                                  </>
                                )}
                              </button>

                              {/* Dropdown Menu */}
                              {dropdownOpenOrderId === order.id && completed && (
                                <div className="absolute right-0 z-50 mt-2.5 w-56 rounded-2xl border border-gray-100 bg-white p-1.5 shadow-[0_10px_38px_rgba(11,30,91,0.15),0_4px_12px_rgba(0,0,0,0.05)] ring-1 ring-black/5">
                                  <div className="border-b border-gray-100 px-3 py-2">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                      Download format
                                    </p>
                                  </div>

                                  <div className="space-y-0.5 py-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleDownloadVault(
                                          order,
                                          "html"
                                        )
                                      }
                                      className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-blue-50/70"
                                    >
                                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#0b1e5b] transition group-hover:bg-[#0b1e5b] group-hover:text-white">
                                        <Icon name="download" size={15} />
                                      </div>
                                      <div>
                                        <p className="text-xs font-bold text-gray-950 transition group-hover:text-[#0b1e5b]">
                                          Formatted Document
                                        </p>
                                        <p className="text-[11px] font-medium text-gray-400">
                                          Printable HTML / PDF layout
                                        </p>
                                      </div>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleDownloadVault(order, "txt")
                                      }
                                      className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-gray-50"
                                    >
                                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 transition group-hover:bg-gray-900 group-hover:text-white">
                                        <Icon name="download" size={15} />
                                      </div>
                                      <div>
                                        <p className="text-xs font-bold text-gray-950">
                                          Plain Text File
                                        </p>
                                        <p className="text-[11px] font-medium text-gray-400">
                                          Simplified (.txt) format
                                        </p>
                                      </div>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                          <div className="flex flex-col gap-2 border-t border-gray-100 bg-gray-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:px-6">
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <Icon
                            name={completed ? "shield" : "clock"}
                            size={14}
                            className={
                              completed
                                ? "text-green-600"
                                : "text-gray-400"
                            }
                          />

                          <span>
                            {completed
                              ? "Order marked completed"
                              : order.status.toLowerCase() === "disputed"
                              ? "This order is under dispute"
                              : order.status.toLowerCase() === "cancelled"
                              ? "This order has been cancelled"
                              : "Waiting for the next order update"}
                          </span>
                        </div>

                        <span className="text-[11px] font-medium text-gray-400">
                          ID: {order.id}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Security information */}
          <section className="mt-8 overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 to-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0b1e5b] shadow-sm">
                <Icon name="shield" size={20} />
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-950">
                  Your account security matters
                </h3>

                <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-600">
                  Delivery packages should only be accessible to the buyer
                  authorized for the completed order. Keep downloaded account
                  credentials private and secure.
                </p>

                <Link
                  href="/faq"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#0b1e5b] transition hover:underline"
                >
                  Visit Help Center
                  <Icon name="arrow" size={14} />
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>

      {/* Seller Modal */}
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