"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Profile = {
  id: string;
  username: string;
  avatar_url?: string | null;
  trust_score?: number | null;
  role?: string | null;
  followers?: string[] | null;
  following?: string[] | null;
  created_at?: string | null;
};

function formatCompact(value: number) {
  return new Intl.NumberFormat("en", {
    notation: value >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

function formatJoinDate(date?: string | null) {
  if (!date) return "Member";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Member";

  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function normalizeTrustScore(value: unknown) {
  const score = Number(value ?? 0);

  return Number.isFinite(score)
    ? Math.min(100, Math.max(0, score))
    : 0;
}

function getTrustLabel(score: number) {
  if (score >= 95) return "Excellent reputation";
  if (score >= 85) return "Highly trusted";
  if (score >= 70) return "Good standing";
  if (score >= 40) return "Building reputation";
  return "New reputation";
}

function getTrustDescription(score: number) {
  if (score >= 95) {
    return "This seller has an excellent trust score on AccMarket.";
  }

  if (score >= 85) {
    return "This seller meets AccMarket's trusted seller threshold.";
  }

  if (score >= 70) {
    return "This seller has a developing positive reputation.";
  }

  if (score >= 40) {
    return "This seller is building their reputation on AccMarket.";
  }

  return "Review seller details and deal information before purchasing.";
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ProfileIcon({
  name,
  size = 18,
  className = "",
}: {
  name: string;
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
    "aria-hidden": true as const,
    className,
  };

  switch (name) {
    case "arrow":
      return (
        <svg {...common}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );

    case "back":
      return (
        <svg {...common}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );

    case "shield":
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );

    case "users":
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="10" cy="7" r="4" />
          <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );

    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" />
        </svg>
      );

    case "share":
      return (
        <svg {...common}>
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4" />
        </svg>
      );

    case "copy":
      return (
        <svg {...common}>
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
        </svg>
      );

    case "check":
      return (
        <svg {...common}>
          <path d="m5 12 4 4L19 6" />
        </svg>
      );

    case "plus":
      return (
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );

    case "sparkles":
      return (
        <svg {...common}>
          <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
          <path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z" />
        </svg>
      );

    case "alert":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4m0 4h.01" />
        </svg>
      );

    case "external":
      return (
        <svg {...common}>
          <path d="M14 3h7v7" />
          <path d="M10 14 21 3" />
          <path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6" />
        </svg>
      );

    default:
      return null;
  }
}

function VerifiedBadge({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label="Verified seller"
      className="shrink-0"
    >
      <path
        d="M12 2.1 14.8 4l3.4-.1 1.1 3.2 2.8 1.9-1 3.3 1 3.3-2.8 1.9-1.1 3.2-3.4-.1-2.8 1.9-2.8-1.9-3.4.1-1.1-3.2-2.8-1.9 1-3.3-1-3.3 2.8-1.9 1.1-3.2 3.4.1L12 2.1Z"
        fill="#1877F2"
      />
      <path
        d="m8.5 12.1 2.3 2.3 4.8-5"
        stroke="white"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function PublicSellerProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();

  const rawUsername = Array.isArray(params.username)
    ? params.username[0]
    : params.username;

  let usernameParam = rawUsername || "";

  try {
    usernameParam = decodeURIComponent(usernameParam);
  } catch {
    // Retain the original value if the URL encoding is malformed.
  }

  const [seller, setSeller] = useState<Profile | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [loadingFollow, setLoadingFollow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => {
      setToast(null);
    }, 2800);

    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const {
        data: { user },
      } = await supabase.auth.getUser();

      const userId = user?.id ?? null;

      setCurrentUserId(userId);

      let profileQuery = supabase.from("profiles").select("*");

      if (UUID_REGEX.test(usernameParam)) {
        profileQuery = profileQuery.or(
          `id.eq.${usernameParam},username.eq.${usernameParam}`
        );
      } else {
        profileQuery = profileQuery.ilike("username", usernameParam);
      }

      const { data: sellerData, error: profileError } =
        await profileQuery.maybeSingle();

      if (profileError) throw profileError;

      if (!sellerData) {
        throw new Error(`@${usernameParam} profile could not be found.`);
      }

      setSeller(sellerData as Profile);

      if (userId) {
        const { data: myProfile, error: myProfileError } = await supabase
          .from("profiles")
          .select("following")
          .eq("id", userId)
          .maybeSingle();

        if (myProfileError) throw myProfileError;

        const myFollowing: string[] = Array.isArray(myProfile?.following)
          ? myProfile.following
          : [];

        setIsFollowing(myFollowing.includes(sellerData.id));
      } else {
        setIsFollowing(false);
      }
    } catch (err: unknown) {
      console.error("Failed to load public seller profile:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Failed to load seller profile."
      );
    } finally {
      setLoading(false);
    }
  }, [usernameParam]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const isOwnProfile = Boolean(
    currentUserId && seller && currentUserId === seller.id
  );

  const followersCount = Array.isArray(seller?.followers)
    ? seller.followers.length
    : 0;

  const followingCount = Array.isArray(seller?.following)
    ? seller.following.length
    : 0;

  const trustScore = normalizeTrustScore(seller?.trust_score);
  const isTrusted = trustScore >= 85;

  const handleToggleFollow = async () => {
    if (!seller || loadingFollow) return;

    if (!currentUserId) {
      router.push("/login");
      return;
    }

    if (isOwnProfile) return;

    const previousState = isFollowing;
    const nextState = !previousState;

    try {
      setLoadingFollow(true);
      setIsFollowing(nextState);

      // Optimistic update for the visible follower count.
      setSeller((previousSeller) => {
        if (!previousSeller) return null;

        const existing = Array.isArray(previousSeller.followers)
          ? previousSeller.followers
          : [];

        const updated = nextState
          ? existing.includes(currentUserId)
            ? existing
            : [...existing, currentUserId]
          : existing.filter((id) => id !== currentUserId);

        return {
          ...previousSeller,
          followers: updated,
        };
      });

      const response = await fetch("/api/seller/follow", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          seller_id: seller.id,
          action: nextState ? "follow" : "unfollow",
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not update follow status.");
      }

      showToast(
        nextState
          ? `You're now following @${seller.username}`
          : `You unfollowed @${seller.username}`
      );
    } catch (err: unknown) {
      // Roll back the optimistic UI if the request fails.
      setIsFollowing(previousState);

      setSeller((previousSeller) => {
        if (!previousSeller) return null;

        const existing = Array.isArray(previousSeller.followers)
          ? previousSeller.followers
          : [];

        const restored = previousState
          ? existing.includes(currentUserId)
            ? existing
            : [...existing, currentUserId]
          : existing.filter((id) => id !== currentUserId);

        return {
          ...previousSeller,
          followers: restored,
        };
      });

      showToast(
        err instanceof Error
          ? err.message
          : "Could not update follow status."
      );
    } finally {
      setLoadingFollow(false);
    }
  };

  const getPublicProfileUrl = () => {
    if (typeof window === "undefined" || !seller) return "";

    return `${window.location.origin}/profile/${encodeURIComponent(
      seller.username
    )}`;
  };

  const handleCopyProfile = async () => {
    const url = getPublicProfileUrl();

    if (!url) return;

    try {
      await navigator.clipboard.writeText(url);
      showToast("Profile link copied!");
    } catch {
      showToast("Could not copy the link. Please try sharing instead.");
    }
  };

  const handleShareProfile = async () => {
    if (sharing || !seller) return;

    const url = getPublicProfileUrl();

    if (!url) return;

    const shareData = {
      title: `@${seller.username} on AccMarket`,
      text: `Check out @${seller.username}'s seller profile on AccMarket.`,
      url,
    };

    try {
      setSharing(true);

      if (
        typeof navigator.share === "function" &&
        (!navigator.canShare || navigator.canShare(shareData))
      ) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(url);
        showToast("Profile link copied!");
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return;

      showToast("Unable to share the profile right now.");
    } finally {
      setSharing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f7f8fc]">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
            <div className="h-9 w-32 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-100" />
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
          <div className="h-72 animate-pulse rounded-[28px] border border-slate-200 bg-white sm:h-96" />

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="h-32 animate-pulse rounded-2xl bg-white" />
            <div className="h-32 animate-pulse rounded-2xl bg-white" />
            <div className="col-span-2 h-32 animate-pulse rounded-2xl bg-white sm:col-span-1" />
          </div>
        </main>
      </div>
    );
  }

  if (error || !seller) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fc] px-4 py-10">
        <div className="w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-7 text-center shadow-sm sm:p-9">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ProfileIcon name="alert" size={30} />
          </div>

          <h1 className="mt-5 text-2xl font-black tracking-tight text-slate-950">
            Seller not found
          </h1>

          <p className="mt-2 break-words text-sm leading-6 text-slate-500">
            {error || "This seller profile does not exist."}
          </p>

          <Link
            href="/marketplace"
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0b1e5b] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#142d78]"
          >
            Explore marketplace
            <ProfileIcon name="arrow" size={16} />
          </Link>
        </div>
      </div>
    );
  }

  const joinedYear = seller.created_at
    ? new Date(seller.created_at).getFullYear()
    : null;

  const joinedDate = seller.created_at
    ? new Date(seller.created_at)
    : null;

  const validJoinedDate =
    joinedDate && !Number.isNaN(joinedDate.getTime());

  return (
    <div className="min-h-screen overflow-x-clip bg-[#f7f8fc] pb-8 text-slate-950">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]"
          >
            <ProfileIcon name="back" size={16} />
            <span>Back</span>
          </button>

          <Link
            href="/marketplace"
            aria-label="AccMarket marketplace"
            className="flex min-w-0 items-center gap-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0b1e5b] text-sm font-black text-white shadow-sm">
              A
            </span>

            <span className="truncate text-sm font-black tracking-tight text-slate-950 sm:text-base">
              Acc<span className="text-[#1877F2]">Market</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyProfile()}
              aria-label="Copy seller profile link"
              title="Copy profile link"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-[#0b1e5b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]"
            >
              <ProfileIcon name="copy" size={17} />
            </button>

            <button
              type="button"
              onClick={() => void handleShareProfile()}
              disabled={sharing}
              aria-label="Share seller profile"
              title="Share profile"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b1e5b] text-white shadow-sm transition hover:bg-[#142d78] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] disabled:cursor-wait disabled:opacity-60"
            >
              <ProfileIcon name="share" size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-8 pt-5 sm:px-6 sm:pt-8">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex items-center gap-2 text-xs font-medium text-slate-400"
        >
          <Link
            href="/marketplace"
            className="transition hover:text-[#1877F2]"
          >
            Marketplace
          </Link>

          <span aria-hidden="true">/</span>

          <span className="font-semibold text-slate-600">
            Seller profile
          </span>
        </nav>

        {/* Main Profile */}
        <section className="overflow-hidden rounded-[26px] border border-slate-200/80 bg-white shadow-[0_8px_35px_rgba(15,23,42,0.045)] sm:rounded-[32px]">
          {/* Banner */}
          <div className="relative h-32 overflow-hidden bg-gradient-to-br from-[#091747] via-[#12317b] to-[#1877F2] sm:h-44">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,255,255,0.20),transparent_30%),radial-gradient(circle_at_20%_100%,rgba(96,165,250,0.24),transparent_35%)]" />

            <div className="absolute -right-8 -top-24 h-64 w-64 rounded-full border border-white/10 sm:-right-4 sm:-top-32 sm:h-80 sm:w-80" />

            <div className="absolute -right-1 -top-16 h-52 w-52 rounded-full border border-white/10 sm:h-64 sm:w-64" />

            <div className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/90 backdrop-blur-md sm:left-7 sm:top-6">
              <ProfileIcon name="sparkles" size={14} />
              AccMarket seller
            </div>

            {isTrusted && (
              <div className="absolute right-4 top-5 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur-md sm:right-7 sm:top-6 sm:text-xs">
                <ProfileIcon name="shield" size={14} />
                Trusted seller
              </div>
            )}

            <div className="absolute bottom-4 left-5 hidden text-xs font-medium text-white/65 sm:left-7 sm:block">
              Connect with sellers. Trade with more confidence.
            </div>
          </div>

          <div className="px-5 pb-5 sm:px-8 sm:pb-8 lg:px-9">
            {/* Identity and Actions */}
            <div className="relative px-5 pb-6 pt-0 sm:px-7 sm:pb-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                {/* Seller Identity */}
                   <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
                  <div className="-mt-10 relative h-24 w-24 shrink-0 overflow-hidden rounded-[24px] border-4 border-white bg-slate-100 shadow-lg sm:-mt-12 sm:h-28 sm:w-28">
                    {seller.avatar_url ? (
                      <Image
                        src={seller.avatar_url}
                        alt={`${seller.username}'s avatar`}
                        fill
                        sizes="112px"
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0b1e5b] to-[#1877F2] text-3xl font-black text-white">
                        {seller.username?.charAt(0).toUpperCase() || "S"}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 pt-1 sm:pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="break-all text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
                        @{seller.username}
                      </h1>
                      {isTrusted && <VerifiedBadge size={20} />}
                    </div>

                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {formatJoinDate(seller.created_at)}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        {(seller.role || "Member").replace(/_/g, " ")}
                      </span>

                      {isTrusted && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[10px] font-bold text-[#1877F2]">
                          <ProfileIcon name="shield" size={13} />
                          Trusted seller
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Desktop Actions */}
                <div className="hidden shrink-0 items-center gap-2 pt-4 sm:flex">
                  {!isOwnProfile && (
                    <button
                      type="button"
                      disabled={loadingFollow}
                      onClick={() => void handleToggleFollow()}
                      className={`inline-flex h-11 min-w-36 items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                        isFollowing
                          ? "border border-slate-200 bg-white text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          : "bg-[#0b1e5b] text-white shadow-sm hover:bg-[#142d78]"
                      }`}
                    >
                      {loadingFollow ? (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      ) : (
                        <ProfileIcon name={isFollowing ? "check" : "plus"} size={16} />
                      )}
                      {loadingFollow
                        ? "Updating..."
                        : isFollowing
                          ? "Following"
                          : "Follow seller"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleShareProfile()}
                    disabled={sharing}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <ProfileIcon name="share" size={16} />
                    Share
                  </button>
                </div>
              </div>
            </div>

            {/* Seller Statistics */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-7 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 transition hover:border-blue-100 hover:bg-blue-50/30">
                <div className="flex items-center gap-2 text-slate-500">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#1877F2] shadow-sm">
                    <ProfileIcon name="users" size={17} />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">Followers</span>
                </div>
                <p className="mt-3 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                  {formatCompact(followersCount)}
                </p>
                <p className="mt-1 text-[11px] leading-4 text-slate-500">
                  Following this seller
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 transition hover:border-violet-100 hover:bg-violet-50/30">
                <div className="flex items-center gap-2 text-slate-500">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-violet-600 shadow-sm">
                    <ProfileIcon name="users" size={17} />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">Following</span>
                </div>
                <p className="mt-3 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                  {formatCompact(followingCount)}
                </p>
                <p className="mt-1 text-[11px] leading-4 text-slate-500">
                  Sellers followed
                </p>
              </div>

              <div className="col-span-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 transition hover:border-emerald-100 hover:bg-emerald-50/30 sm:col-span-1">
                <div className="flex items-center gap-2 text-slate-500">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm">
                    <ProfileIcon name="calendar" size={17} />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">Member since</span>
                </div>
                <p className="mt-3 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                  {seller.created_at
                    ? new Date(seller.created_at).getFullYear()
                    : "—"}
                </p>
                <p className="mt-1 text-[11px] leading-4 text-slate-500">
                  {formatJoinDate(seller.created_at)}
                </p>
              </div>
            </div>

            {/* Mobile Actions */}
            <div className="mt-5 grid grid-cols-1 gap-2 sm:hidden">
              {!isOwnProfile && (
                <button
                  type="button"
                  disabled={loadingFollow}
                  onClick={() => void handleToggleFollow()}
                  className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold transition disabled:opacity-60 ${
                    isFollowing
                      ? "border border-slate-200 bg-white text-slate-700"
                      : "bg-[#0b1e5b] text-white shadow-sm"
                  }`}
                >
                  {loadingFollow ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  ) : (
                    <ProfileIcon name={isFollowing ? "check" : "plus"} size={16} />
                  )}
                  {loadingFollow
                    ? "Updating..."
                    : isFollowing
                      ? "Following"
                      : "Follow seller"}
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleShareProfile()}
                disabled={sharing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                <ProfileIcon name="share" size={16} />
                Share seller profile
              </button>
            </div>

          </div>
        </section>

        {/* Trust Score */}
        <section className="mt-5 overflow-hidden rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-sm sm:mt-6 sm:p-6">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0b1e5b] text-white shadow-sm sm:h-12 sm:w-12">
              <ProfileIcon name="shield" size={23} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-slate-950 sm:text-base">
                    Seller trust score
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    A reputation indicator based on platform history.
                  </p>
                </div>

                <span
                  className={`rounded-xl px-3 py-1.5 text-sm font-black ${
                    isTrusted
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-blue-50 text-blue-700"
                  }`}
                >
                  {trustScore}%
                </span>
              </div>

              <div
                className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label="Seller trust score"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={trustScore}
              >
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    isTrusted
                      ? "bg-gradient-to-r from-emerald-500 to-emerald-400"
                      : "bg-gradient-to-r from-[#0b1e5b] to-[#1877F2]"
                  }`}
                  style={{ width: `${trustScore}%` }}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <ProfileIcon name="sparkles" size={14} />
                  {getTrustLabel(trustScore)}
                </span>
                <span className="text-[11px] text-slate-400">
                  {isTrusted ? "High trust standing" : "Standard seller standing"}
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-[60] flex w-max max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/10 bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-2xl sm:bottom-7 sm:px-5 sm:py-3.5 sm:text-sm"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <ProfileIcon name="check" size={15} />
          </span>
          <span className="break-words">{toast}</span>
        </div>
      )}
    </div>
  );
}