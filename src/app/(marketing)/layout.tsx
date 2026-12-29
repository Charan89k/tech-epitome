import { AdProvider } from "@/components/ads/ad-provider";
import { ConsentBanner } from "@/components/ads/consent-banner";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { getServerAdContext } from "@/lib/ads/server";
import { isSignedIn } from "@/lib/auth/session";

export default async function MarketingLayout({ children }: LayoutProps<"/">) {
  const [signedIn, adCtx] = await Promise.all([isSignedIn(), getServerAdContext()]);

  return (
    <AdProvider
      adsConfigured={adCtx.adsConfigured}
      clientId={adCtx.clientId}
      isAdFree={adCtx.isAdFree}
      isAdmin={adCtx.isAdmin}
      nonce={adCtx.nonce}
      initialConsent={adCtx.consent}
      consentModeDefault={adCtx.consentModeDefault}
    >
      <div className="flex min-h-dvh flex-col">
        <SiteHeader signedIn={signedIn} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </div>
      <ConsentBanner />
    </AdProvider>
  );
}
