"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";

import { isAdEligiblePathname } from "@/lib/ads/config";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_MAX_AGE_SECONDS,
  buildConsentModeState,
  parseAdConsent,
  serializeAdConsent,
  type AdConsent,
  type ConsentModeSignal,
} from "@/lib/ads/consent";
import { productForPath } from "@/lib/navigation";

declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[];
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __teAdSenseLoaded?: boolean;
  }
}

export type AdContextValue = {
  adsConfigured: boolean;
  clientId: string | null;
  isAdFree: boolean;
  isCampus: boolean;
  routeEligible: boolean;
  consent: AdConsent | null;
  scriptReady: boolean;
  bannerOpen: boolean;
  setBannerOpen: (open: boolean) => void;
  saveConsent: (prefs: { ads: boolean; personalized: boolean }) => void;
  /** True only when EVERY client- and server-derived check passes right now. */
  canRenderAdHere: boolean;
};

const AdContext = createContext<AdContextValue | null>(null);

export function useAdContext(): AdContextValue | null {
  return useContext(AdContext);
}

type Props = {
  adsConfigured: boolean;
  clientId: string | null;
  isAdFree: boolean;
  isAdmin: boolean;
  nonce?: string;
  initialConsent: AdConsent | null;
  consentModeDefault: ConsentModeSignal;
  children: React.ReactNode;
};

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : undefined;
}

function writeConsentCookie(value: string) {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE_NAME}=${value}; Path=/; Max-Age=${CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
}

function updateGtagConsent(
  consent: AdConsent | null,
  defaultMode: ConsentModeSignal
) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer ?? [];
  if (!window.gtag) {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
  }
  window.gtag("consent", "update", buildConsentModeState(consent, defaultMode));
}

/**
 * Learn-only advertising boundary.
 *
 * Never mounted globally in RootLayout, never renders ads on Campus, never
 * enables Auto Ads, and never injects the AdSense script until:
 *   1. Ads are enabled and configured with a real client ID
 *   2. User is NOT a platform admin and NOT a paid ad-free subscriber
 *   3. Current pathname is NOT Campus and IS in the explicit allowlist
 *   4. User has explicitly consented to advertising cookies
 *
 * Also guards against Next.js client-side navigation leakage: if the AdSense
 * script was ever loaded during a Learn session and the user navigates into
 * Campus, we trigger a clean full document navigation so third-party ad JS
 * cannot persist in Campus memory.
 */
export function AdProvider({
  adsConfigured,
  clientId,
  isAdFree,
  isAdmin,
  nonce,
  initialConsent,
  consentModeDefault,
  children,
}: Props) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<AdConsent | null>(() => {
    if (initialConsent) return initialConsent;
    return parseAdConsent(readCookie(CONSENT_COOKIE_NAME));
  });
  const [scriptReady, setScriptReady] = useState(false);
  const [manualBannerOpen, setManualBannerOpen] = useState(false);
  const injectedRef = useRef(false);

  const isCampus = productForPath(pathname) === "campus";
  const routeEligible = isAdEligiblePathname(pathname);
  const blockedByAccount = isAdFree || isAdmin;

  const shouldPromptConsent = Boolean(
    adsConfigured && clientId && !blockedByAccount && !isCampus && routeEligible
  );
  const bannerOpen =
    shouldPromptConsent && (manualBannerOpen || consent === null);

  const canRenderAdHere = Boolean(
    adsConfigured &&
      clientId &&
      !blockedByAccount &&
      !isCampus &&
      routeEligible &&
      consent?.ads
  );

  // Guard against Learn -> Campus SPA navigation after AdSense JS loaded.
  useEffect(() => {
    if (isCampus && typeof window !== "undefined" && window.__teAdSenseLoaded) {
      window.location.replace(pathname);
    }
  }, [isCampus, pathname]);

  // Load Google AdSense manual script ONLY when strictly eligible.
  useEffect(() => {
    if (!canRenderAdHere || !clientId) return;
    if (typeof window === "undefined") return;

    // Initialize Google Consent Mode v2 state before loading adsbygoogle.
    window.dataLayer = window.dataLayer ?? [];
    if (!window.gtag) {
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
    }
    window.gtag("consent", "default", buildConsentModeState(consent, consentModeDefault));
    window.adsbygoogle = window.adsbygoogle ?? [];

    // Enforce manual slots only — explicitly suppress Auto Ads page-level pushes.
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-te-adsense="true"]`
    );
    if (existing || injectedRef.current) {
      window.__teAdSenseLoaded = true;
      return;
    }

    injectedRef.current = true;
    const script = document.createElement("script");
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.teAdsense = "true";
    if (nonce) script.nonce = nonce;
    script.onload = () => {
      window.__teAdSenseLoaded = true;
      setScriptReady(true);
    };
    script.onerror = () => {
      setScriptReady(false);
    };
    document.head.appendChild(script);
  }, [canRenderAdHere, clientId, consent, consentModeDefault, nonce]);

  const saveConsent = useCallback(
    (prefs: { ads: boolean; personalized: boolean }) => {
      const next: AdConsent = {
        v: 1,
        ads: prefs.ads,
        personalized: prefs.ads ? prefs.personalized : false,
        updatedAt: new Date().toISOString(),
      };
      writeConsentCookie(
        serializeAdConsent({ ads: next.ads, personalized: next.personalized })
      );
      setConsent(next);
      setManualBannerOpen(false);
      updateGtagConsent(next, consentModeDefault);
      if (!next.ads) {
        setScriptReady(false);
      }
    },
    [consentModeDefault]
  );

  const value = useMemo<AdContextValue>(
    () => ({
      adsConfigured,
      clientId,
      isAdFree,
      isCampus,
      routeEligible,
      consent,
      scriptReady,
      bannerOpen,
      setBannerOpen: setManualBannerOpen,
      saveConsent,
      canRenderAdHere,
    }),
    [
      adsConfigured,
      clientId,
      isAdFree,
      isCampus,
      routeEligible,
      consent,
      scriptReady,
      bannerOpen,
      saveConsent,
      canRenderAdHere,
    ]
  );

  return <AdContext.Provider value={value}>{children}</AdContext.Provider>;
}
