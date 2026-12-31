"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { 
  DesktopSidebar, 
  MobileHeader, 
  MobileMenuDrawer, 
  DesktopHeader, 
  BottomNav 
} from "@/components/navigation";

type Listing = {
  id: string;
  title?: string | null;
  platform: string;
  price: number | string;
  description?: string | null;
  followers?: number | null;
  follower_count?: number | null;
  account_age?: string | null;
  region?: string | null;
  country?: string | null;
  image_url?: string | null;
  images?: string[] | null;
  seller_id?: string | null;
  seller_username?: string | null;
  trust_score?: number | null; // <-- Add this
  status?: string | null;
  created_at?: string | null;
};


type Platform = {
  id: string;
  name: string;
  logo: string;
  description: string;
  accent: string;
};

type Notice = {
  type: "success" | "error" | "info";
  message: string;
};

const supabase = createClient();

const PLATFORMS: Platform[] = [
  {
    id: "facebook",
    name: "Facebook",
    logo: "/platforms/facebook.png",
    description: "Facebook accounts",
    accent: "#1877F2",
  },
  {
    id: "instagram",
    name: "Instagram",
    logo: "/platforms/instagram.png",
    description: "Instagram accounts",
    accent: "#D9469B",
  },
  {
    id: "tiktok",
    name: "TikTok",
    logo: "/platforms/tiktok.png",
    description: "TikTok accounts",
    accent: "#111827",
  },
  {
    id: "x",
    name: "X",
    logo: "/platforms/twitter.png",
    description: "X accounts",
    accent: "#111827",
  },
  {
    id: "discord",
    name: "Discord",
    logo: "/platforms/discord.png",
    description: "Discord accounts",
    accent: "#5865F2",
  },
  {
    id: "snapchat",
    name: "Snapchat",
    logo: "/platforms/snapchat.png",
    description: "Snapchat accounts",
    accent: "#D4B800",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    logo: "/platforms/linkedin.png",
    description: "LinkedIn accounts",
    accent: "#0A66C2",
  },
  {
    id: "reddit",
    name: "Reddit",
    logo: "/platforms/reddit.png",
    description: "Reddit accounts",
    accent: "#FF4500",
  },
  {
    id: "pinterest",
    name: "Pinterest",
    logo: "/platforms/pinterest.png",
    description: "Pinterest accounts",
    accent: "#BD081C",
  },
  {
    id: "twitch",
    name: "Twitch",
    logo: "/platforms/twitch.png",
    description: "Twitch accounts",
    accent: "#9146FF",
  },
];

function canonicalPlatform(value?: string | null) {
  const normalized = (value || "").trim().toLowerCase();

  if (normalized === "twitter" || normalized === "x.com") return "x";

  return normalized;
}

function formatPrice(value: number | string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "₦0";

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatNumber(value?: number | null) {
  if (value == null || !Number.isFinite(Number(value))) return null;

  return new Intl.NumberFormat("en", {
    notation: Number(value) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(Number(value));
}

function getFollowers(listing: Listing) {
  return listing.followers ?? listing.follower_count ?? null;
}

function getListingImage(listing: Listing) {
  return (
    listing.image_url ||
    (Array.isArray(listing.images) ? listing.images[0] : null) ||
    null
  );
}

function getListingTitle(listing: Listing) {
  return listing.title?.trim() || `${listing.platform} account`;
}

function getSellerName(listing: Listing) {
  return listing.seller_username?.trim() || "Verified marketplace seller";
}

function Icon({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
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
    "aria-hidden": true as const,
  };

  switch (name) {
    case "search":
      return (
        <svg {...common}>
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.5 4.5" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...common}>
          <path d="M5 12h14" />
          <path d="m13 5 7 7-7 7" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "layers":
      return (
        <svg {...common}>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 12 9 5 9-5" />
          <path d="m3 16 9 5 9-5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="m5 12 4 4L19 6" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="m18 6-12 12M6 6l12 12" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      );
    case "external":
      return (
        <svg {...common}>
          <path d="M14 4h6v6" />
          <path d="m20 4-9 9" />
          <path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
        </svg>
      );
    default:
      return null;
  }
}

function PlatformLogo({
  platform,
  size = 38,
}: {
  platform: Platform;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className="platform-logo"
      style={{
        width: size,
        height: size,
        backgroundColor: `${platform.accent}12`,
        color: platform.accent,
      }}
    >
      {!failed ? (
        <Image
          src={platform.logo}
          alt={`${platform.name} logo`}
          width={size - 12}
          height={size - 12}
          className="platform-logo-image"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="platform-logo-letter">
          {platform.name.charAt(0)}
        </span>
      )}
    </div>
  );
}

function ListingCard({
  listing,
  platform,
  onNavigate,
}: {
  listing: Listing;
  platform: Platform;
  onNavigate: (platformId: string, listingId: string) => void;
}) {
  const image = getListingImage(listing);
  const followers = getFollowers(listing);

  return (
    <article className="listing-card">
      <button
        type="button"
        className="listing-image-button"
        onClick={() => onNavigate(canonicalPlatform(listing.platform), listing.id)}
        aria-label={`View ${getListingTitle(listing)}`}
      >
        {image ? (
          <Image
            src={image}
            alt={getListingTitle(listing)}
            fill
            sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 240px"
            className="listing-image"
            unoptimized
          />
        ) : (
          <div className="listing-image-placeholder">
            <PlatformLogo platform={platform} size={58} />
          </div>
        )}

        <span className="listing-platform-badge">
          <PlatformLogo platform={platform} size={23} />
          {platform.name}
        </span>
      </button>

      <div className="listing-content">
        <div className="listing-title-row">
          <h3>{getListingTitle(listing)}</h3>
          <span className="approved-indicator" title="Approved listing">
            <Icon name="check" size={13} />
          </span>
        </div>

        <p className="listing-seller flex items-center gap-1.5">
  Seller <span>@{getSellerName(listing)}</span>

  {Number(listing.trust_score || 0) >= 85 && (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className="h-[12px] w-[12px] shrink-0"
      fill="none"
      role="img"
      aria-label="Verified Seller"
    >
      <path
        d="M12 1.5
          L14.35 2.45
          L16.85 1.95
          L18.25 4.1
          L20.6 5.05
          L20.8 7.6
          L22.5 9.5
          L21.65 12
          L22.5 14.5
          L20.8 16.4
          L20.6 18.95
          L18.25 19.9
          L16.85 22.05
          L14.35 21.55
          L12 22.5
          L9.65 21.55
          L7.15 22.05
          L5.75 19.9
          L3.4 18.95
          L3.2 16.4
          L1.5 14.5
          L2.35 12
          L1.5 9.5
          L3.2 7.6
          L3.4 5.05
          L5.75 4.1
          L7.15 1.95
          L9.65 2.45 Z"
        fill="#0866FF"
      />
      <path
        d="M7.5 12.1L10.3 14.8L16.7 8.8"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )}
</p>

        <div className="listing-metadata">
          {followers != null && (
            <span>
              <Icon name="layers" size={14} />
              {formatNumber(followers)} followers
            </span>
          )}

          {(listing.region || listing.country) && (
            <span>
              <span className="metadata-dot" />
              {listing.region || listing.country}
            </span>
          )}
        </div>

        <div className="listing-footer">
          <div>
            <span className="price-caption">Price</span>
            <strong>{formatPrice(listing.price)}</strong>
          </div>

          <button
            type="button"
            className="listing-view-button"
            onClick={() => onNavigate(canonicalPlatform(listing.platform), listing.id)}
            aria-label={`View details for ${getListingTitle(listing)}`}
          >
            <Icon name="arrow" size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}

function ListingSkeleton() {
  return (
    <div className="listing-skeleton">
      <div className="skeleton skeleton-image" />
      <div className="skeleton-body">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line short" />
        <div className="skeleton skeleton-price" />
      </div>
    </div>
  );
}


function XIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

function ShieldCheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
    </svg>
  );
}

function CheckCircleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function ArrowRightIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
    </svg>
  );
}

function SellerUpgradeModal({
  profile,
  onClose,
  onStartVerification,
}: {
  profile: any;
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
          <XIcon className="h-4 w-4" />
        </button>

        <div className="relative px-6 pb-7 pt-8 sm:px-8 sm:pb-8 sm:pt-9">
          <div className="mx-auto flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-[#d7e1ef] bg-[#f1f5fb] text-[#0b1e5b] shadow-[0_8px_25px_rgba(11,30,91,0.08)]">
            <ShieldCheckIcon className="h-8 w-8" />
          </div>

          <div className="mt-5 text-center">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-[#f8fafc] px-2.5 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0b1e5b]" />
              <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#6b7280]">
                Seller verification
              </span>
            </div>

            <h3 id="seller-access-title" className="text-[22px] font-black tracking-tight text-[#111111] sm:text-2xl">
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
                <ShieldCheckIcon className="h-4 w-4" />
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
                <CheckCircleIcon className="h-3 w-3 text-emerald-600" />
                <span className="text-[9px] font-bold text-emerald-700">
                  Active
                </span>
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
                  <ShieldCheckIcon className="h-4 w-4" />
                </div>
                <p className="mt-2.5 text-[11px] font-bold text-[#111111]">Secure escrow</p>
                <p className="mt-1 text-[9px] leading-relaxed text-[#9ca3af]">Trade through protected escrow.</p>
              </div>

              <div className="rounded-2xl border border-[#e5e7eb] bg-white p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1f5fb] text-[#0b1e5b]">
                  <ArrowRightIcon className="h-4 w-4" />
                </div>
                <p className="mt-2.5 text-[11px] font-bold text-[#111111]">List accounts</p>
                <p className="mt-1 text-[9px] leading-relaxed text-[#9ca3af]">Create listings for buyers.</p>
              </div>

              <div className="rounded-2xl border border-[#e5e7eb] bg-white p-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1f5fb] text-[#0b1e5b]">
                  <CheckCircleIcon className="h-4 w-4" />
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
                <ArrowRightIcon className="h-3.5 w-3.5" />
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
            <ShieldCheckIcon className="h-3 w-3 text-[#9ca3af]" />
            <span className="text-[9px] font-medium text-[#9ca3af]">
              Verification helps keep the AccMarket marketplace trusted.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}


function MarketplaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [showSellerModal, setShowSellerModal] = useState(false); 

  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);
  const [search, setSearch] = useState("");

  // Read search query from URL when page loads or URL changes[span_1](start_span)[span_1](end_span)
  useEffect(() => {
    const querySearch = searchParams.get("search");
    if (querySearch) {
      setSearch(querySearch);
    }
  }, [searchParams]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const showNotice = useCallback((next: Notice) => {
    setNotice(next);
    window.setTimeout(() => {
      setNotice((current) =>
        current?.message === next.message ? null : current
      );
    }, 4000);
  }, []);


  useEffect(() => {
    let active = true;

    async function loadMarketplace() {
      setLoading(true);
      setPageError("");

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!active) return;
        setIsLoggedIn(Boolean(user));

        if (user) {
          const { data: profileData } = await supabase
            .from("profiles")
            .select("username, email, avatar_url, role")
            .eq("id", user.id)
            .single();

          if (profileData) setUserProfile(profileData);
        }

        const [listingResult, notificationResult] = await Promise.all([
          supabase
            .from("listings")
            .select("*")
            .eq("status", "approved")
            .order("created_at", { ascending: false })
            .limit(250),

          user
            ? supabase
                .from("notifications")
                .select("id", { count: "exact", head: true })
                .eq("user_id", user.id)
                .eq("is_read", false)
            : Promise.resolve({ count: 0, error: null }),
        ]);

        if (listingResult.error) throw listingResult.error;

        const rawListings = (listingResult.data || []) as Listing[];

        const sellerIds = [
          ...new Set(
            rawListings
              .map((item) => item.seller_id)
              .filter((id): id is string => Boolean(id))
          ),
        ];

                let sellerNames = new Map<string, string>();
        let sellerScores = new Map<string, number>();

        if (sellerIds.length) {
          const { data: sellers, error: sellersError } = await supabase
            .from("profiles")
            .select("id, username, trust_score")
            .in("id", sellerIds);

          if (!sellersError && sellers) {
            sellerNames = new Map(
              sellers.map((seller) => [
                seller.id as string,
                (seller.username as string) || "seller",
              ])
            );
            sellerScores = new Map(
              sellers.map((seller) => [
                seller.id as string,
                Number(seller.trust_score) || 0,
              ])
            );
          }
        }

        const mapped = rawListings.map((item) => ({
          ...item,
          seller_username:
            item.seller_username ||
            (item.seller_id ? sellerNames.get(item.seller_id) : undefined) ||
            "seller",
          trust_score:
            (item as any).trust_score ??
            (item.seller_id ? sellerScores.get(item.seller_id) : undefined) ??
            0,
        }));

        if (!active) return;

        setListings(mapped);
        setUnreadCount(notificationResult.count || 0);
      } catch (error) {
        console.error("Marketplace loading failed:", error);

        if (active) {
          setPageError(
            "We couldn't load the collections right now. Please try again."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
          setAuthChecking(false);
        }
      }
    }

    void loadMarketplace();

    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const handleListAccountClick = () => {
    const role = (userProfile?.role || "").toLowerCase();

    if (!role || role === "buyer" || role === "member") {
      setShowSellerModal(true);
      return;
    }

    router.push("/dashboard/sell");
  };

  const platformSections = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return PLATFORMS.map((platform) => {
      const matchingListings = listings.filter((listing) => {
        if (canonicalPlatform(listing.platform) !== platform.id) return false;

        if (!normalizedSearch) return true;

        const searchableText = [
          platform.name,
          listing.title,
          listing.description,
          listing.region,
          listing.country,
          listing.seller_username,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchableText.includes(normalizedSearch);
      });

      return {
        ...platform,
        total: matchingListings.length,
        items: matchingListings.slice(0, 4),
      };
    }).filter((section) => section.total > 0);
  }, [listings, search]);

  const totalListings = listings.length;

    const openCollection = (platformId: string) => {
    router.push(`/marketplace/${platformId}`);
  };


    const handleNavigateToListing = (platformId: string, listingId: string) => {
    router.push(`/marketplace/${platformId}?listing=${listingId}`);
  };


  const featuredPlatforms = useMemo(() => {
    return [...PLATFORMS]
      .map((platform) => ({
        ...platform,
        count: listings.filter(
          (listing) =>
            canonicalPlatform(listing.platform) === platform.id
        ).length,
      }))
      .filter((platform) => platform.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [listings]);

  return (
    <div className={`accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111] ${isLoggedIn ? "lg:pl-[260px]" : ""}`}>
      {authChecking ? (
        <div className="w-full">
          <header className="am-topbar">
            <Link href="/" className="am-brand" aria-label="AccMarket home">
              <span className="am-brand-mark">A</span>
              <span>AccMarket</span>
            </Link>
          </header>
          <main className="marketplace-page">
            <div className="am-container">
              <section className="am-hero">
                <div className="am-eyebrow">
                  <span className="am-eyebrow-dot" />
                  Your digital marketplace
                </div>
                <h1>Find your next<br /><span>digital account.</span></h1>
              </section>
              <section className="am-section">
                <div className="am-collection">
                  <div className="am-skeleton-grid">
                    {[0, 1, 2, 3].map((item) => (
                      <ListingSkeleton key={item} />
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </main>
        </div>
      ) : (
        <>
          {/* Conditional Navigation / Sidebar for Logged-In vs Guest Users */}
          {isLoggedIn ? (
            <>
              <DesktopSidebar
                profile={userProfile}
                hasUnread={unreadCount > 0}
                onSignOut={handleSignOut}
                onListAccountClick={handleListAccountClick}
              />
              <MobileHeader setMobileMenuOpen={setMobileMenuOpen} />
              <MobileMenuDrawer
                isOpen={mobileMenuOpen}
                setIsOpen={setMobileMenuOpen}
                profile={userProfile}
                hasUnread={unreadCount > 0}
                onSignOut={handleSignOut}
                onListAccountClick={handleListAccountClick}
              />
              <DesktopHeader
                profile={userProfile}
                hasUnread={unreadCount > 0}
                pageTitle="Marketplace"
                sectionLabel="Explore"
              />
              <BottomNav hasUnread={unreadCount > 0} />
            </>
          ) : (
            <header className="am-topbar">
              <Link href="/" className="am-brand" aria-label="AccMarket home">
                <span className="am-brand-mark">A</span>
                <span>AccMarket</span>
              </Link>
              <div className="am-auth-actions">
                <Link href="/login" className="am-secondary-btn">Log in</Link>
                <Link href="/signup" className="am-primary-btn">Get started</Link>
              </div>
            </header>
          )}

          <main className="marketplace-page">
            <div className="am-container">
              <section className="am-hero">
                <div className="am-eyebrow">
                  <span className="am-eyebrow-dot" />
                  Your digital marketplace
                </div>

                <h1>
                  Find your next
                  <br />
                  <span>digital account.</span>
                </h1>

                <p className="am-hero-description">
                  Explore account collections from different platforms. Compare
                  available listings, check the details, and start a secure
                  transaction with a seller.
                </p>

                <form
                  className="am-search"
                  role="search"
                  onSubmit={(event) => {
                    event.preventDefault();

                    if (search.trim()) {
                      document
                        .getElementById("am-collections")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }
                  }}
                >
                  <Icon name="search" size={21} />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search collections, sellers or listings..."
                    aria-label="Search marketplace collections"
                  style={{ outline: "none" }}

/>
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Clear search"
                      title="Clear search"
                    >
                      <Icon name="close" size={17} />
                    </button>
                  )}
                </form>

                <div className="am-hero-trust">
                  <span>
                    <Icon name="check" size={15} />
                    Approved listings
                  </span>
                  <span>
                    <Icon name="shield" size={15} />
                    Escrow-focused transactions
                  </span>
                  <span>
                    <Icon name="clock" size={15} />
                    Browse anytime
                  </span>
                </div>
              </section>

              <section className="am-stats" aria-label="Marketplace overview">
                <div className="am-stat">
                  <div className="am-stat-label">Available listings</div>
                  <div className="am-stat-value">
                    {loading ? "—" : totalListings.toLocaleString()}
                  </div>
                  <div className="am-stat-footnote">Approved marketplace listings</div>
                </div>

                <div className="am-stat">
                  <div className="am-stat-label">Collections</div>
                  <div className="am-stat-value">
                    {loading ? "—" : PLATFORMS.length}
                  </div>
                  <div className="am-stat-footnote">Platforms to explore</div>
                </div>
              </section>

              {!loading && !pageError && featuredPlatforms.length > 0 && (
                <section className="am-section">
                  <div className="am-section-heading">
                    <div>
                      <p className="am-section-kicker">Explore</p>
                      <h2>Featured collections</h2>
                      <p className="am-section-subtitle">
                        Jump straight to the platforms you’re interested in.
                      </p>
                    </div>
                  </div>

                  <div className="am-featured-grid">
                    {featuredPlatforms.map((platform) => (
                      <button
                        key={platform.id}
                        type="button"
                        className="am-featured-card"
                        onClick={() => openCollection(platform.id)}
                      >
                        <PlatformLogo platform={platform} size={39} />
                        <span className="am-featured-copy">
                          <strong>{platform.name}</strong>
                          <span>
                            {platform.count}{" "}
                            {platform.count === 1 ? "listing" : "listings"}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="am-section" id="am-collections">
                <div className="am-section-heading">
                  <div>
                    <p className="am-section-kicker">Handpicked previews</p>
                    <h2>
                      {search.trim() ? "Search results" : "Browse collections"}
                    </h2>
                    <p className="am-section-subtitle">
                      Preview up to four listings per collection. Open a collection
                      to see everything available.
                    </p>
                  </div>
                </div>

                {pageError ? (
                  <div className="am-error-panel" role="alert">
                    <strong>Marketplace unavailable</strong>
                    <p>{pageError}</p>
                    <button
                      type="button"
                      className="am-retry-button"
                      onClick={() => window.location.reload()}
                    >
                      Try again
                    </button>
                  </div>
                ) : loading ? (
                  <>
                    {[0, 1].map((section) => (
                      <div className="am-collection" key={section}>
                        <div className="am-collection-header">
                          <div className="am-collection-title">
                            <div className="skeleton" style={{ width: 40, height: 40, borderRadius: 12 }} />
                            <div>
                              <div className="skeleton" style={{ width: 130, height: 15, borderRadius: 5 }} />
                              <div className="skeleton" style={{ width: 90, height: 10, marginTop: 8, borderRadius: 5 }} />
                            </div>
                          </div>
                        </div>
                        <div className="am-skeleton-grid">
                          {[0, 1, 2, 3].map((item) => (
                            <ListingSkeleton key={item} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </>
                ) : platformSections.length === 0 ? (
                  <div className="am-empty">
                    <div className="am-empty-icon">
                      <Icon name="search" size={23} />
                    </div>
                    <h3>
                      {search.trim()
                        ? "No matching collections"
                        : "No listings available yet"}
                    </h3>
                    <p>
                      {search.trim()
                        ? "Try another search term, or clear your search to see all available collections."
                        : "There are no approved listings to preview right now. Check back soon for new accounts."}
                    </p>
                    {search.trim() && (
                      <button type="button" onClick={() => setSearch("")}>
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  platformSections.map((section) => (
                    <section className="am-collection" key={section.id}>
                      <div className="am-collection-header">
                        <div className="am-collection-title">
                          <PlatformLogo platform={section} size={42} />
                          <div>
                            <h3>{section.name}</h3>
                            <p>
                              {section.total}{" "}
                              {section.total === 1 ? "listing" : "listings"} available
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="am-text-link"
                          onClick={() => openCollection(section.id)}
                          aria-label={`View all ${section.name} listings`}
                        >
                          View all
                          <Icon name="arrow" size={16} />
                        </button>
                      </div>

                      <div className="am-listing-grid">
                        {section.items.map((listing) => (
                          <ListingCard
                            key={listing.id}
                            listing={listing}
                            platform={section}
                            onNavigate={handleNavigateToListing}
                          />
                        ))}
                      </div>
                    </section>
                  ))
                )}
              </section>

              <section className="am-section">
                <div className="am-section-heading">
                  <div>
                    <p className="am-section-kicker">Simple process</p>
                    <h2>How it works</h2>
                    <p className="am-section-subtitle">
                      Three simple steps to get started.
                    </p>
                  </div>
                </div>

                <div className="am-how-it-works">
                  <div className="am-step">
                    <div className="am-step-number">01</div>
                    <div>
                      <h3>Explore a collection</h3>
                      <p>
                        Preview available accounts, then open a collection to compare
                        more listings and details.
                      </p>
                    </div>
                  </div>

                  <div className="am-step">
                    <div className="am-step-number">02</div>
                    <div>
                      <h3>Review before buying</h3>
                      <p>
                        Check the listing description, seller, price, and available
                        account information.
                      </p>
                    </div>
                  </div>

                  <div className="am-step">
                    <div className="am-step-number">03</div>
                    <div>
                      <h3>Complete the transaction</h3>
                      <p>
                        Follow the marketplace transaction flow and use the
                        designated dispute process if something goes wrong.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              <section className="am-bottom-cta">
                <div>
                  <h2>Ready to explore more?</h2>
                  <p>
                    Browse a complete platform collection to see all matching
                    listings, compare options, and find the right fit.
                  </p>
                </div>

                                <Link
                  href="/marketplace/facebook"
                  className="am-cta-button"
                >

                  Explore marketplace
                  <Icon name="arrow" size={17} />
                </Link>
              </section>

              <footer className="am-footer">
                <span>© {new Date().getFullYear()} AccMarket</span>
                <div className="am-footer-links">
                  <Link href="/terms">Terms</Link>
                  <Link href="/faq">Help & FAQ</Link>
                  <Link href="/contact">Contact</Link>
                </div>
              </footer>
            </div>
          </main>
        </>
      )}

         {notice && (
        <div
          className={`am-toast ${notice.type}`}
          role={notice.type === "error" ? "alert" : "status"}
        >
          <span className="am-toast-icon">
            <Icon
              name={
                notice.type === "success"
                  ? "check"
                  : notice.type === "error"
                    ? "close"
                    : "bell"
              }
              size={16}
            />
          </span>
          <span>{notice.message}</span>
        </div>
      )}
    
      {/* Seller Upgrade Modal */}
      {showSellerModal && (
        <SellerUpgradeModal
          profile={userProfile}
          onClose={() => setShowSellerModal(false)}
          onStartVerification={() => {
            setShowSellerModal(false);
            router.push("/dashboard/settings/verification");
          }}
        />
      )}
    </div>
  );
}

export default function MarketplacePage() {
  return (
    <Suspense
      fallback={
        <div className="accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111]" />
      }
    >
      <MarketplaceContent />
    </Suspense>
  );
}