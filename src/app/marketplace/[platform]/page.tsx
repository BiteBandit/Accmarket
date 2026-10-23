"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

import {
  DesktopSidebar,
  MobileHeader,
  MobileMenuDrawer,
  DesktopHeader,
  BottomNav,
} from "@/components/navigation";

const PAGE_SIZE = 24;
const BRAND = "#0b1e5b";
const supabase = createClient();

type Listing = {
  id: string;
  title: string;
  platform: string;
  price: number | string;
  description?: string | null;
  followers?: number | string | null;
  follower_count?: number | string | null;
  account_age?: string | null;
  account_region?: string | null;
  region?: string | null;
  country?: string | null;
  image_url?: string | null;
  preview_image_url?: string | null;
  images?: string[] | null;
  login_format?: string | null;
  seller_id?: string | null;
  seller_username?: string | null;
  trust_score?: number | null;
  status?: string | null;
  created_at?: string | null;
  profile_link?: string | null;
};

type Profile = {
  id: string;
  username?: string | null;
  trust_score?: number | null;
};

type PlatformConfig = {
  name: string;
  description: string;
  color: string;
  logo: string;
};

type Filters = {
  minPrice: string;
  maxPrice: string;
  region: string;
  minFollowers: string;
  trustedOnly: boolean;
};

const EMPTY_FILTERS: Filters = {
  minPrice: "",
  maxPrice: "",
  region: "",
  minFollowers: "",
  trustedOnly: false,
};

const PLATFORMS: Record<string, PlatformConfig> = {
  facebook: {
    name: "Facebook",
    description: "Explore Facebook accounts from marketplace sellers.",
    color: "#1877F2",
    logo: "/platforms/facebook.png",
  },
  instagram: {
    name: "Instagram",
    description: "Discover Instagram accounts for your next project.",
    color: "#C13584",
    logo: "/platforms/instagram.png",
  },
  tiktok: {
    name: "TikTok",
    description: "Browse TikTok accounts and creator profiles.",
    color: "#111111",
    logo: "/platforms/tiktok.png",
  },
  x: {
    name: "X",
    description: "Browse X accounts available in the marketplace.",
    color: "#111111",
    logo: "/platforms/twitter.png",
  },
  discord: {
    name: "Discord",
    description: "Explore Discord accounts and communities.",
    color: "#5865F2",
    logo: "/platforms/discord.png",
  },
  snapchat: {
    name: "Snapchat",
    description: "Discover Snapchat accounts from sellers.",
    color: "#D8B600",
    logo: "/platforms/snapchat.png",
  },
  linkedin: {
    name: "LinkedIn",
    description: "Browse LinkedIn accounts and profiles.",
    color: "#0A66C2",
    logo: "/platforms/linkedin.png",
  },
  reddit: {
    name: "Reddit",
    description: "Explore Reddit accounts offered by sellers.",
    color: "#FF4500",
    logo: "/platforms/reddit.png",
  },
  pinterest: {
    name: "Pinterest",
    description: "Browse Pinterest accounts and profiles.",
    color: "#BD081C",
    logo: "/platforms/pinterest.png",
  },
  twitch: {
    name: "Twitch",
    description: "Discover Twitch accounts and creator profiles.",
    color: "#9146FF",
    logo: "/platforms/twitch.png",
  },
};

function canonicalPlatform(value: string) {
  const normalized = decodeURIComponent(value || "").toLowerCase().trim();

  if (["twitter", "twitter.com", "x.com"].includes(normalized)) {
    return "x";
  }

  return normalized.replace(/\.com$/, "");
}

function money(value: unknown) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatNumber(value: unknown) {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number)) return "0";

  return new Intl.NumberFormat("en", {
    notation: number >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(number);
}

function followersOf(listing: Listing) {
  return Number(listing.follower_count ?? listing.followers ?? 0);
}

function imageOf(listing: Listing) {
  return (
    listing.preview_image_url ||
    listing.image_url ||
    listing.images?.[0] ||
    ""
  );
}

function regionOf(listing: Listing) {
  return (
    listing.account_region ||
    listing.region ||
    listing.country ||
    "Not specified"
  );
}

function sellerName(listing: Listing) {
  return (
    listing.seller_username ||
    (listing.seller_id
      ? `Seller ${listing.seller_id.slice(0, 6)}`
      : "Marketplace seller")
  );
}

function Icon({
  name,
  size = 18,
}: {
  name: string;
  size?: number;
}) {
  const paths: Record<string, ReactNode> = {
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    filter: <path d="M4 6h16M7 12h10m-7 6h4" />,
    close: <path d="m18 6-12 12M6 6l12 12" />,
    arrow: <path d="m9 18 6-6-6-6" />,
    back: <path d="m15 18-6-6 6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    bag: (
      <>
        <path d="M5 8h14l1 13H4L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="m21 15-5-5L5 21" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5" />
        <path d="M4 17v-5h5" />
        <path d="M5.6 9A7 7 0 0 1 17.3 6L20 12" />
        <path d="M18.4 15A7 7 0 0 1 6.7 18L4 12" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="2" />
        <path d="M3 9h18" />
        <path d="M16 14h2" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] ?? paths.bag}
    </svg>
  );
}

function Button({
  children,
  onClick,
  variant = "primary",
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  className?: string;
}) {
  const variants = {
    primary: "bg-[#0b1e5b] text-white hover:bg-[#142d78]",
    secondary:
      "border border-gray-200 bg-white text-gray-900 hover:bg-gray-50",
    ghost: "text-gray-600 hover:bg-gray-100",
    danger: "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

function Modal({
  children,
  onClose,
  title,
  subtitle,
  wide = false,
}: {
  children: ReactNode;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wide?: boolean;
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl ${
          wide ? "max-w-4xl" : "max-w-xl"
        }`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-gray-950">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200"
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </section>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white p-4">
      <div className="aspect-[16/10] animate-pulse bg-gray-100 rounded-2xl" />
      <div className="space-y-4 pt-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
        <div className="h-3 w-full animate-pulse rounded bg-gray-100" />
        <div className="h-12 animate-pulse rounded-2xl bg-gray-100" />
      </div>
    </div>
  );
}

function ListingCard({
  listing,
  platform,
  onViewMore,
  onBuy,
  onNotify,
}: {
  listing: Listing;
  platform: PlatformConfig;
  onViewMore: (listing: Listing) => void;
  onBuy: (listing: Listing) => void;
  onNotify: (message: string, type?: "success" | "info") => void;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [followingState, setFollowingState] = useState(false);
  const [loadingFollow, setLoadingFollow] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const trusted = Number(listing.trust_score ?? 0) >= 85;

  useEffect(() => {
    let active = true;

    async function checkFollowStatus() {
      if (!listing.seller_id) return;

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || !active) return;

      const { data } = await supabase
        .from("seller_followers")
        .select("id")
        .eq("follower_id", user.id)
        .eq("seller_id", listing.seller_id)
        .maybeSingle();

      if (active) setFollowingState(!!data);
    }

    void checkFollowStatus();

    return () => {
      active = false;
    };
  }, [listing.seller_id]);

  useEffect(() => {
    if (!menuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () =>
      document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const link = `${window.location.origin}/marketplace/${platform.name.toLowerCase()}?listing=${listing.id}`;

    try {
      await navigator.clipboard.writeText(link);
      onNotify("Listing link copied to clipboard!", "success");
    } catch {
      onNotify("Could not copy link. Please try again.", "info");
    }

    setMenuOpen(false);
  };

  // Handle Server-Side Follow / Unfollow via API Route
  const handleToggleFollow = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!listing.seller_id) {
      onNotify("Seller information is unavailable.", "info");
      setMenuOpen(false);
      return;
    }

    try {
      setLoadingFollow(true);

      const response = await fetch("/api/seller/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seller_id: listing.seller_id,
          action: followingState ? "unfollow" : "follow",
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          router.push("/login");
          return;
        }
        throw new Error(result.error || "Failed to update follow status.");
      }

      setFollowingState(!followingState);
      onNotify(
        followingState
          ? `Unfollowed @${sellerName(listing)}`
          : `Successfully followed @${sellerName(listing)}!`,
        followingState ? "info" : "success"
      );
    } catch (err: any) {
      onNotify(err.message || "Could not update follow status. Try again.", "info");
    } finally {
      setLoadingFollow(false);
      setMenuOpen(false);
    }
  };

  const handleViewLive = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (listing.profile_link) {
      window.open(
        listing.profile_link,
        "_blank",
        "noopener,noreferrer"
      );
    } else {
      onViewMore(listing);
    }

    setMenuOpen(false);
  };

  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-visible rounded-[28px] border border-[#e2e8f0] bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-md">

      {/* Seller Header */}
      <div className="mb-3 flex min-w-0 items-center justify-between gap-1.5">
        <div className="inline-flex min-w-0 max-w-[calc(100%-28px)] items-center gap-1 rounded-full bg-[#ebfbf3] px-2.5 py-1 text-[#108563]">
          <svg
            className="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>

          <span className="truncate text-[11px] font-black uppercase tracking-tight">
            @{sellerName(listing)}
          </span>

          {trusted && (
            <svg
              className="h-3.5 w-3.5 shrink-0 text-[#1877F2]"
              viewBox="0 0 24 24"
              role="img"
              aria-label="Trusted seller"
            >
              <path
                fill="currentColor"
                d="M12 2l2.4 2.4 3.4-.7.7 3.4 3.1 1.6-1.6 3.1 1.6 3.1-3.1 1.6-.7 3.4-3.4-.7L12 22l-2.4-2.4-3.4.7-.7-3.4-3.1-1.6 1.6-3.1-1.6-3.1 3.1-1.6.7-3.4 3.4.7L12 2z"
              />
              <path
                d="M9 12l2 2 4-4"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          )}
        </div>

        {/* 3-Dot Dropdown Menu */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            aria-label="More options"
            aria-expanded={menuOpen}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#64748b] transition hover:bg-slate-100"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="12" cy="5" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="12" cy="19" r="1.8" />
            </svg>
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 z-50 w-40 overflow-hidden rounded-xl border border-gray-100 bg-white py-1.5 text-xs font-semibold text-gray-700 shadow-xl">
              <button
                type="button"
                disabled={loadingFollow}
                onClick={handleToggleFollow}
                className="flex w-full items-center px-3.5 py-2 text-left hover:bg-slate-50 disabled:opacity-50"
              >
                {loadingFollow
                  ? "Updating..."
                  : followingState
                    ? "Unfollow seller"
                    : "Follow seller"}
              </button>

              <button
                type="button"
                onClick={handleViewLive}
                className="flex w-full items-center px-3.5 py-2 text-left hover:bg-slate-50"
              >
                View live
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="flex w-full items-center border-t border-slate-100 px-3.5 py-2 text-left hover:bg-slate-50"
              >
                Copy link
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Platform Thumbnail Container */}
      <button
        type="button"
        onClick={() => onViewMore(listing)}
        aria-label={`View details for ${platform.name}`}
        className="relative mb-3 flex h-[100px] w-full shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-[#f0f5ff] transition-colors hover:bg-[#e6efff]"
      >
        <div className="relative h-[56px] w-[56px]">
          <Image
            src={platform.logo}
            alt={`${platform.name} logo`}
            fill
            sizes="56px"
            className="object-contain"
            unoptimized
          />
        </div>
      </button>

      {/* Account Username Title */}
      <div className="min-w-0 mb-2">
        <h3 className="truncate text-[15px] font-black tracking-tight text-[#0f172a]">
          @{listing.account_username || "username"}
        </h3>
      </div>

      {/* Metadata Row */}
      <div className="mb-3 grid grid-cols-3 gap-1 text-[#64748b]">
        {/* Region */}
        <div className="flex flex-col items-start min-w-0">
          <svg
            className="h-4 w-4 mb-0.5 text-[#64748b]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            <path d="M2 12h20" />
          </svg>
          <span className="truncate text-[10px] font-bold text-[#64748b] uppercase">
            {regionOf(listing) || "Unknown"}
          </span>
        </div>

        {/* Followers */}
        <div className="flex flex-col items-start min-w-0">
          <svg
            className="h-4 w-4 mb-0.5 text-[#64748b]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M17 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M9 21v-2a4 4 0 0 0-3-3.87" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span className="truncate text-[10px] font-bold text-[#64748b] uppercase">
            {formatNumber(followersOf(listing))}
          </span>
        </div>

        {/* Account Age */}
        <div className="flex flex-col items-start min-w-0">
          <svg
            className="h-4 w-4 mb-0.5 text-[#64748b]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <span className="truncate text-[10px] font-bold text-[#64748b] uppercase leading-tight">
            {listing.account_age || "N/A"}
          </span>
        </div>
      </div>

      {/* View Details Link */}
      <button
        type="button"
        onClick={() => onViewMore(listing)}
        className="mb-3 inline-flex w-fit text-left text-[11px] font-extrabold text-[#2563eb] transition hover:underline"
      >
        View more details
      </button>

      {/* Price */}
      <div className="mb-4">
        <span className="block truncate text-[20px] font-black tracking-tight text-[#5851ea]">
          {money(listing.price)}
        </span>
      </div>

      {/* Purchase Button with Cart Icon */}
      <div className="mt-auto flex justify-center">
        <button
          type="button"
          onClick={() => onBuy(listing)}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[14px] bg-[#0c1322] px-4 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#18233c] active:scale-[0.98]"
        >
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="9" cy="21" r="1" />
            <circle cx="20" cy="21" r="1" />
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
          </svg>
          PURCHASE
        </button>
      </div>
    </article>
  );
}


function AccountDetailsModal({
  listing,
  platform,
  onClose,
  onBuy,
}: {
  listing: Listing;
  platform: PlatformConfig;
  onClose: () => void;
  onBuy: (listing: Listing) => void;
}) {
  const images = useMemo(
    () =>
      [
        ...new Set(
          [
            listing.preview_image_url,
            listing.image_url,
            ...(listing.images ?? []),
          ].filter(
            (value): value is string =>
              typeof value === "string" && value.trim().length > 0
          )
        ),
      ],
    [listing.preview_image_url, listing.image_url, listing.images]
  );

  const [activeImage, setActiveImage] = useState(0);
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const activeImageUrl = images[activeImage];
  const activeImageFailed =
    !activeImageUrl || failedImages.includes(activeImageUrl);

  const markImageFailed = (url: string) => {
    setFailedImages((previous) =>
      previous.includes(url) ? previous : [...previous, url]
    );
  };

  const details = [
    { label: "Username", value: listing.title || "Not specified" },
    { label: "Region", value: regionOf(listing) || "Not specified" },
    {
      label: "Followers",
      value: formatNumber(followersOf(listing)),
    },
    {
      label: "Account year",
      value: listing.account_age || "Not specified",
    },
    {
      label: "Login format",
      value:
        listing.login_format ||
        "Email/password, username/password",
    },
  ];

  return (
    <Modal
      title="Account details"
      subtitle="Review the screenshots and account information."
      onClose={onClose}
      wide
    >
      <div className="flex max-h-[85vh] flex-col overflow-hidden bg-white">
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
          {/* IMAGE GALLERY */}
          <section className="min-w-0 border-b border-gray-100 p-4 sm:p-5 md:border-b-0 md:border-r md:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-gray-900">
                Account screenshots
              </p>

              {images.length > 0 && (
                <span className="text-xs text-gray-500">
                  {activeImage + 1} / {images.length}
                </span>
              )}
            </div>

            {/* Main image */}
            <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50 sm:min-h-[340px] md:min-h-[400px]">
              {activeImageUrl && !activeImageFailed ? (
                <Image
                  key={activeImageUrl}
                  src={activeImageUrl}
                  alt={`${listing.title} screenshot ${activeImage + 1}`}
                  width={1400}
                  height={1200}
                  unoptimized
                  onError={() => markImageFailed(activeImageUrl)}
                  className="block h-auto max-h-[60vh] w-full object-contain"
                />
              ) : (
                <div className="flex min-h-[240px] flex-col items-center justify-center px-5 text-center sm:min-h-[340px]">
                  <Icon name="image" size={30} />
                  <p className="mt-3 text-sm font-medium text-gray-700">
                    No preview available
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    An account screenshot could not be displayed.
                  </p>
                </div>
              )}
            </div>

            {/* Thumbnails */}
            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {images.map((image, index) => {
                  const failed = failedImages.includes(image);

                  return (
                    <button
                      key={`${image}-${index}`}
                      type="button"
                      onClick={() => setActiveImage(index)}
                      aria-label={`View screenshot ${index + 1}`}
                      aria-pressed={activeImage === index}
                      className={`relative flex h-[68px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gray-50 transition ${
                        activeImage === index
                          ? "border-[#0b1e5b] ring-1 ring-[#0b1e5b]"
                          : "border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      {!failed ? (
                        <Image
                          src={image}
                          alt=""
                          fill
                          sizes="84px"
                          unoptimized
                          onError={() => markImageFailed(image)}
                          className="object-cover"
                        />
                      ) : (
                        <Icon name="image" size={18} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* ACCOUNT DETAILS */}
          <section className="flex min-w-0 flex-col p-4 sm:p-5 md:p-6">
            <div className="border-b border-gray-100 pb-5">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                {platform.name}
              </p>

              <h2 className="mt-2 break-words text-xl font-bold leading-7 text-gray-950">
                {listing.title || "Account listing"}
              </h2>

              <div className="mt-5">
                <p className="text-xs text-gray-500">Price</p>
                <p className="mt-1 text-3xl font-bold tracking-tight text-[#0b1e5b]">
                  {money(listing.price)}
                </p>
              </div>
            </div>

            {/* Simple detail rows */}
            <div className="py-2">
              {details.map((detail) => (
                <div
                  key={detail.label}
                  className="flex items-start justify-between gap-4 border-b border-gray-100 py-3.5 last:border-b-0"
                >
                  <span className="shrink-0 text-sm text-gray-500">
                    {detail.label}
                  </span>

                  <span className="max-w-[62%] break-words text-right text-sm font-medium text-gray-900">
                    {detail.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Description */}
            <div className="mt-3">
              <h3 className="text-sm font-semibold text-gray-900">
                Description
              </h3>

              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-600">
                {listing.description?.trim() ||
                  "No description has been provided by the seller."}
              </p>
            </div>

            {/* Actions */}
            <div className="mt-auto flex flex-col-reverse gap-2 pt-5 sm:flex-row">
              <Button
                variant="secondary"
                onClick={onClose}
                className="w-full sm:flex-1"
              >
                Close
              </Button>

              <Button
                onClick={() => onBuy(listing)}
                className="w-full bg-[#0b1e5b] text-white hover:bg-[#142d78] sm:flex-[1.5]"
              >
                <span className="inline-flex items-center justify-center gap-2">
                  <Icon name="bag" size={16} />
                  Buy now
                </span>
              </Button>
            </div>
          </section>
        </div>
      </div>
    </Modal>
  );
}

function CheckoutModal({
  listing,
  onClose,
  onSuccess,
  onLogin,
}: {
  listing: Listing;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onLogin: () => void;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [escrowFeePercentage, setEscrowFeePercentage] = useState<number>(20);

  useEffect(() => {
    let active = true;

    async function loadCheckoutData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;

      setUserId(user?.id ?? null);
      setCheckingAuth(false);

      if (user?.id) {
        const { data: walletData } = await supabase
          .from("wallets")
          .select("available_balance")
          .eq("user_id", user.id)
          .maybeSingle();

        if (active && walletData) {
          setWalletBalance(Number(walletData.available_balance ?? 0));
        }
      }

      const { data: settingsData } = await supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "escrow_fee_percentage")
        .maybeSingle();

      if (active && settingsData?.value) {
        const parsedFee = Number(settingsData.value);
        if (Number.isFinite(parsedFee)) {
          setEscrowFeePercentage(parsedFee);
        }
      }
    }

    void loadCheckoutData();
    return () => {
      active = false;
    };
  }, []);

  const itemPrice = Number(listing.price ?? 0);
  const escrowFeeAmount = (itemPrice * escrowFeePercentage) / 100;
  const totalPayable = itemPrice + escrowFeeAmount;

    const router = useRouter();

  const purchase = async () => {
    if (!userId) {
      onLogin();
      return;
    }

    if (!confirmed) {
      setError("Please confirm that you have reviewed this purchase.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/marketplace/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ listingId: listing.id }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message ||
          result.error ||
          "We could not complete this purchase. Please try again."
        );
      }

      onSuccess(
        result.message ||
        "Purchase submitted successfully. Redirecting to chat..."
      );

      // Redirect the buyer to the chat page alongside the conversation id if returned
      if (result.conversation_id) {
        setTimeout(() => {
          router.push(`/dashboard/messages/${result.conversation_id}`);
        }, 1200);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };



  return (
    <Modal
      title="Secure checkout"
      subtitle="Review your order before confirming."
      onClose={onClose}
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-gray-50 p-3">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-200">
            {imageOf(listing) ? (
              <Image src={imageOf(listing)} alt={listing.title} fill sizes="80px" className="object-cover" unoptimized />
            ) : (
              <div className="flex h-full items-center justify-center text-gray-400">
                <Icon name="image" size={24} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-bold text-gray-950">{listing.title}</p>
            <p className="mt-1 text-xs text-gray-500">@{sellerName(listing)}</p>
            <p className="mt-2 font-extrabold text-gray-950">{money(itemPrice)}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 font-bold text-gray-900">
            <Icon name="wallet" size={18} />
            Payment summary
          </div>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3 text-gray-600">
              <span>Account price</span>
              <span className="font-semibold text-gray-900">{money(itemPrice)}</span>
            </div>
            <div className="flex justify-between gap-3 text-gray-600">
              <span>Escrow protection fee ({escrowFeePercentage}%)</span>
              <span className="font-semibold text-gray-900">{money(escrowFeeAmount)}</span>
            </div>
            <div className="flex justify-between gap-3 border-t border-gray-100 pt-3 text-gray-900 font-bold">
              <span>Total amount</span>
              <span className="text-[#5851EA]">{money(totalPayable)}</span>
            </div>
          </div>
        </div>

        {userId && (
          <div className="rounded-xl border border-gray-200 p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-gray-600">Available wallet balance</span>
              <span className="font-bold text-gray-900">
                {walletBalance === null ? "Check at checkout" : money(walletBalance)}
              </span>
            </div>
          </div>
        )}

        {!checkingAuth && !userId && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-5 text-amber-900">
            Sign in to purchase this account.{" "}
            <button type="button" onClick={onLogin} className="font-bold underline underline-offset-2">
              Sign in
            </button>
          </div>
        )}

        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-gray-50 p-3">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-[#0b1e5b]"
          />
          <span className="text-xs leading-5 text-gray-600">
            I have reviewed the account details and agree to the marketplace checkout and escrow terms.
          </span>
        </label>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-5 text-red-700">
            {error}
          </div>
        )}
        <Button
          onClick={purchase}
          disabled={checkingAuth || loading || !confirmed}
          className="w-full"
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Processing purchase…
            </>
          ) : (
            <>
              <Icon name="shield" size={17} />
              Confirm &amp; Pay {money(totalPayable)}
            </>
          )}
        </Button>
      </div>
    </Modal>
  );
}

function FilterFields({
  value,
  onChange,
}: {
  value: Filters;
  onChange: (next: Filters) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">Minimum price (₦)</label>
        <input
          inputMode="numeric"
          type="number"
          min="0"
          value={value.minPrice}
          onChange={(event) => onChange({ ...value, minPrice: event.target.value })}
          placeholder="0"
          className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-[#0b1e5b] focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">Maximum price (₦)</label>
        <input
          inputMode="numeric"
          type="number"
          min="0"
          value={value.maxPrice}
          onChange={(event) => onChange({ ...value, maxPrice: event.target.value })}
          placeholder="No limit"
          className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-[#0b1e5b] focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">Region or country</label>
        <input
          value={value.region}
          onChange={(event) => onChange({ ...value, region: event.target.value })}
          placeholder="e.g. Nigeria, US"
          className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-[#0b1e5b] focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">Minimum followers</label>
        <input
          inputMode="numeric"
          type="number"
          min="0"
          value={value.minFollowers}
          onChange={(event) => onChange({ ...value, minFollowers: event.target.value })}
          placeholder="Any audience size"
          className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-[#0b1e5b] focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 p-3">
        <input
          type="checkbox"
          checked={value.trustedOnly}
          onChange={(event) => onChange({ ...value, trustedOnly: event.target.checked })}
          className="mt-1 h-4 w-4 accent-[#0b1e5b]"
        />
        <span>
          <span className="block text-sm font-semibold text-gray-900">Trusted sellers only</span>
          <span className="mt-1 block text-xs leading-5 text-gray-500">Trust score of 85 or higher.</span>
        </span>
      </label>
    </div>
  );
}

export default function PlatformMarketplacePage() {
  const params = useParams<{ platform: string }>();
  

  const platformId = canonicalPlatform(
    Array.isArray(params.platform) ? params.platform[0] : params.platform
  );

  const platform = PLATFORMS[platformId] ?? {
    name: platformId.charAt(0).toUpperCase() + platformId.slice(1),
    description: "Browse available accounts in the marketplace.",
    color: BRAND,
    logo: "/platforms/facebook.png",
  };

  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [unreadCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [listings, setListings] = useState<Listing[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<Filters>(EMPTY_FILTERS);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [checkoutListing, setCheckoutListing] = useState<Listing | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "info" } | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);

  const showToast = useCallback((text: string, type: "success" | "info" = "success") => {
    setToastMessage({ text, type });
    window.setTimeout(() => setToastMessage(null), 3500);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;

      if (!user) {
        setUserProfile(null);
        return;
      }
  
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, username, trust_score")
        .eq("id", user.id)
        .maybeSingle();

      if (active) setUserProfile(profile as Profile | null);
    }

    void loadUser();
    return () => {
      active = false;
    };
  }, []);

  const fetchPage = useCallback(
    async (targetPage: number, replace: boolean) => {
      const requestId = ++requestIdRef.current;

      if (replace) {
        setLoading(true);
        setError("");
      } else {
        setLoadingMore(true);
      }

      try {
        let query = supabase
          .from("listings")
          .select("*", { count: "exact" })
          .eq("status", "approved");

        if (platformId === "x") {
          query = query.in("platform", ["x", "twitter", "x.com"]);
        } else {
          query = query.eq("platform", platformId);
        }

        if (search) {
          const safeSearch = search.replace(/[,%()]/g, " ").replace(/\s+/g, " ").trim();
          if (safeSearch) {
            query = query.or(
              `title.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%`
            );
          }
        }

        if (filters.minPrice.trim()) {
          const value = Number(filters.minPrice);
          if (Number.isFinite(value) && value >= 0) query = query.gte("price", value);
        }

        if (filters.maxPrice.trim()) {
          const value = Number(filters.maxPrice);
          if (Number.isFinite(value) && value >= 0) query = query.lte("price", value);
        }

        if (sort === "price-low") {
          query = query.order("price", { ascending: true });
        } else if (sort === "price-high") {
          query = query.order("price", { ascending: false });
        } else {
          query = query.order("created_at", { ascending: false });
        }

        query = query.range(
          targetPage * PAGE_SIZE,
          targetPage * PAGE_SIZE + PAGE_SIZE - 1
        );

        const { data, error: queryError, count } = await query;
        if (queryError) throw queryError;

        const rawListings = (data ?? []) as Listing[];
        const sellerIds = [...new Set(
          rawListings.map((listing) => listing.seller_id).filter((id): id is string => Boolean(id))
        )];

        let profiles: Profile[] = [];

        if (sellerIds.length) {
          const { data: sellerProfiles } = await supabase
            .from("profiles")
            .select("id, username, trust_score")
            .in("id", sellerIds);

          profiles = (sellerProfiles ?? []) as Profile[];
        }

        const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));

        const merged = rawListings.map((listing) => {
          const profile = listing.seller_id ? profileMap.get(listing.seller_id) : undefined;

          return {
            ...listing,
            seller_username: listing.seller_username || profile?.username || null,
            trust_score: listing.trust_score ?? profile?.trust_score ?? null,
          };
        });

        if (requestId !== requestIdRef.current) return;

        setTotalCount(count ?? 0);
        setPage(targetPage);
        setHasMore(rawListings.length === PAGE_SIZE);
        setListings((current) => replace ? merged : [...current, ...merged]);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;

        setError(err instanceof Error ? err.message : "Unable to load listings.");
        if (replace) {
          setListings([]);
          setTotalCount(0);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [platformId, search, sort, filters.minPrice, filters.maxPrice]
  );

  useEffect(() => {
    setListings([]);
    setPage(0);
    setHasMore(true);
    void fetchPage(0, true);
  }, [fetchPage]);

  const filteredListings = useMemo(
    () =>
      listings.filter((listing) => {
        const region = regionOf(listing).toLowerCase();
        const regionQuery = filters.region.trim().toLowerCase();
 
        if (regionQuery && !region.includes(regionQuery)) return false;
        if (filters.minFollowers && followersOf(listing) < Number(filters.minFollowers)) return false;
        if (filters.trustedOnly && Number(listing.trust_score ?? 0) < 85) return false;

        return true;
      }),
    [listings, filters.region, filters.minFollowers, filters.trustedOnly]
  );

  const activeFilterCount = [
    filters.minPrice,
    filters.maxPrice,
    filters.region,
    filters.minFollowers,
    filters.trustedOnly ? "yes" : "",
  ].filter(Boolean).length;

  const loadMore = useCallback(() => {
    if (!loading && !loadingMore && hasMore && !error) {
      void fetchPage(page + 1, false);
    }
  }, [loading, loadingMore, hasMore, error, fetchPage, page]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || loadingMore || error) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      { rootMargin: "500px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, hasMore, loading, loadingMore, error]);

  const openCheckout = useCallback((listing: Listing) => {
    setSelectedListing(null);
    setCheckoutListing(listing);
  }, []);

  const closeDetails = useCallback(() => setSelectedListing(null), []);
  const closeCheckout = useCallback(() => setCheckoutListing(null), []);

  const applyMobileFilters = () => {
    setFilters(draftFilters);
    setMobileFiltersOpen(false);
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setDraftFilters(EMPTY_FILTERS);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const listAccount = () => router.push("/dashboard/sell");

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-gray-950">
      {userProfile ? (
        <>
          <div className="hidden lg:block">
            <DesktopSidebar
              profile={userProfile}
              hasUnread={unreadCount > 0}
              onSignOut={signOut}
              onListAccountClick={listAccount}
            />
          </div>

          <div className="lg:pl-[260px]">
            <div className="lg:hidden">
              <MobileHeader setMobileMenuOpen={setMobileMenuOpen} />
              <MobileMenuDrawer
                isOpen={mobileMenuOpen}
                setIsOpen={setMobileMenuOpen}
                profile={userProfile}
                hasUnread={unreadCount > 0}
                onSignOut={signOut}
                onListAccountClick={listAccount}
              />
            </div>

            <div className="hidden lg:block">
              <DesktopHeader
                profile={userProfile}
                hasUnread={unreadCount > 0}
                pageTitle={`${platform.name} Collection`}
                sectionLabel="Marketplace"
              />
            </div>
          </div>
        </>
      ) : (
        <header className="flex h-[76px] items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-8">
          <Link href="/" className="text-xl font-extrabold tracking-tight text-[#0b1e5b]">
            AccMarket<span className="text-gray-400">.</span>
          </Link>
         
          <div className="flex items-center gap-3">
            <Link href="/login" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100">Sign in</Link>
            <Link href="/signup" className="rounded-xl bg-[#0b1e5b] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#142d78]">Get started</Link>
          </div>
        </header>
      )}

      <div className={userProfile ? "lg:pl-[260px]" : ""}>
        <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-12 lg:pt-8">
          <div className="mb-5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => router.push(userProfile ? "/dashboard/marketplace" : "/")}
              className="inline-flex items-center gap-2 rounded-lg py-2 text-sm font-semibold text-gray-600 hover:text-[#0b1e5b]"
            >
              <Icon name="back" size={17} />
              {userProfile ? "Marketplace" : "Home"}
            </button>

            {!userProfile && (
              <Link href="/login" className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-800 shadow-sm sm:hidden">
                Sign in
              </Link>
            )}
          </div>

          <section className="relative mb-6 overflow-hidden rounded-3xl bg-[#0b1e5b] px-5 py-7 text-white sm:px-8 sm:py-9 lg:mb-8 lg:px-10">
            <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -right-4 -top-12 h-48 w-48 rounded-full border border-white/10" />
            <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90">
                  <div className="relative h-6 w-6">
                    <Image src={platform.logo} alt={platform.name} fill className="object-contain" unoptimized />
                  </div>
                  AccMarket collection
                </div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[42px]">
                  {platform.name} accounts
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100 sm:text-base">
                  {platform.description} Compare listings, view account details, and purchase through marketplace checkout.
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"><Icon name="bag" size={20} /></div>
                <div>
                  <p className="text-2xl font-extrabold">{totalCount.toLocaleString()}</p>
                  <p className="text-xs text-blue-100">Available listings</p>
                </div>
              </div>
            </div>  
          </section>

   <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex flex-col gap-3 md:flex-row">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"><Icon name="search" size={19} /></span>
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder={`Search ${platform.name} accounts…`}
                  aria-label="Search listings"
                  className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 pl-11 pr-4 text-sm outline-none transition placeholder:text-gray-400 focus:border-[#0b1e5b] focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 md:flex">
                <button
                  type="button"
                  onClick={() => {
                    setDraftFilters(filters);
                    setMobileFiltersOpen(true);
                  }}
                  className="relative inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-800 hover:bg-gray-50"
                >
                  <Icon name="filter" size={17} />
                  Filters
                  {activeFilterCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#0b1e5b] px-1 text-[10px] font-bold text-white">{activeFilterCount}</span>}
                </button>

                <label className="flex h-12 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3">
                  <span className="shrink-0 text-xs font-medium text-gray-500">Sort</span>
                  <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value)}
                    aria-label="Sort listings"
                    className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-gray-800 outline-none"
                  >
                    <option value="newest">Newest</option>
                    <option value="price-low">Price: low to high</option>
                    <option value="price-high">Price: high to low</option>
                  </select>
                </label>
              </div>
            </div>

            {(search || activeFilterCount > 0) && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                {search && <span className="rounded-full bg-gray-100 px-3 py-1.5 text-xs text-gray-700">Search: <strong>{search}</strong></span>}
                {activeFilterCount > 0 && <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800">{activeFilterCount} active filter{activeFilterCount === 1 ? "" : "s"}</span>}
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setSearch("");
                    resetFilters();
                  }}
                  className="ml-auto text-xs font-bold text-gray-600 underline underline-offset-2 hover:text-[#0b1e5b]"
                >
                  Clear all
                </button>
              </div>
            )}
          </section>

          <div className="grid items-start gap-6 xl:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="sticky top-24 hidden rounded-2xl border border-gray-200 bg-white p-5 xl:block">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-bold text-gray-950">Filter listings</h2>
                <button type="button" onClick={resetFilters} className="text-xs font-semibold text-gray-500 hover:text-[#0b1e5b]">Reset</button>
              </div>
              <FilterFields value={filters} onChange={setFilters} />
            </aside>

            <section className="min-w-0">
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-gray-950 sm:text-xl">Explore listings</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {loading ? "Finding available accounts…" : `${filteredListings.length.toLocaleString()} shown on this page`}
                  </p>
                </div>
                {userProfile && (
                  <Button variant="secondary" onClick={listAccount} className="hidden sm:inline-flex">+ Sell an account</Button>
                )}
              </div>
       
              {error && (
                <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5">
                  <p className="font-bold text-red-900">We couldn’t load the listings</p>
                  <p className="mt-1 break-words text-sm leading-5 text-red-700">{error}</p>
                  <Button onClick={() => void fetchPage(0, true)} variant="danger" className="mt-4">
                    <Icon name="refresh" size={16} /> Try again
                  </Button>
                </div>
              )}

              {loading && listings.length === 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 lg:gap-5">
                  {Array.from({ length: 10 }).map((_, index) => <SkeletonCard key={index} />)}
                </div>
              ) : filteredListings.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 lg:gap-5">
                  {filteredListings.map((listing) => (
                    <ListingCard
                      key={listing.id}
                      listing={listing}
                      platform={platform}
                      onViewMore={setSelectedListing}
                      onBuy={openCheckout}
                      onNotify={showToast}
                    />
                  ))}
                </div>
              ) : !error ? (
                <div className="rounded-3xl border border-dashed border-gray-300 bg-white px-5 py-14 text-center sm:px-10 col-span-full">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-100 text-gray-500"><Icon name="search" size={27} /></div>
                  <h3 className="mt-5 text-lg font-extrabold text-gray-950">No matching accounts</h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
                    Try another search or clear your filters to see more available {platform.name} accounts.
                  </p>
                  <Button variant="secondary" onClick={() => {
                    setSearchInput("");
                    setSearch("");
                    resetFilters();
                  }} className="mt-5">
                    Clear search and filters
                  </Button>
                </div>
              ) : null}

              <div ref={sentinelRef} className="h-2" />

              {loadingMore && (
                <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 lg:gap-5">
                  <SkeletonCard />
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              )}

              {!loading && !loadingMore && hasMore && !error && (
                <div className="mt-6 flex justify-center">
                  <Button variant="secondary" onClick={loadMore}>
                    Load more accounts <Icon name="arrow" size={16} />
                  </Button>
                </div>
              )}

              {!loading && !hasMore && listings.length > 0 && (
                <p className="py-8 text-center text-xs text-gray-400">You’ve reached the end of this collection.</p>
              )}
            </section>
          </div>
        </main>
      </div>

      {userProfile && <div className="lg:hidden"><BottomNav hasUnread={unreadCount > 0} /></div>}

      {mobileFiltersOpen && (
        <Modal title="Filter listings" subtitle="Choose your preferences, then apply them." onClose={() => setMobileFiltersOpen(false)}>
          <div className="p-5 sm:p-6">
            <FilterFields value={draftFilters} onChange={setDraftFilters} />
            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-gray-100 pt-4">
              <Button variant="secondary" onClick={() => setDraftFilters(EMPTY_FILTERS)}>Reset filters</Button>
              <Button onClick={applyMobileFilters}>Apply filters</Button>
            </div>
          </div>
        </Modal>
      )}

      {selectedListing && (
        <AccountDetailsModal
          listing={selectedListing}
          platform={platform}
          onClose={closeDetails}
          onBuy={openCheckout}
        />
      )}

      {checkoutListing && (
        <CheckoutModal
          listing={checkoutListing}
          onClose={closeCheckout}
          onSuccess={(msg) => {
            setCheckoutListing(null);
            showToast(msg, "success");
          }}
          onLogin={() => router.push("/login")}
        />
      )}

      {/* Global Floating Toast Alert */}
      {toastMessage && (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[140] flex items-center gap-2.5 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-2xl transition-all">
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${toastMessage.type === "success" ? "bg-emerald-500" : "bg-blue-500"}`}>
            <svg className="h-3.5 w-3.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              {toastMessage.type === "success" ? <polyline points="20 6 9 17 4 12" /> : <circle cx="12" cy="12" r="10" />}
            </svg>
          </span>
          <p className="text-xs font-bold tracking-wide">{toastMessage.text}</p>
        </div>
      )}
    </div>
  );
}