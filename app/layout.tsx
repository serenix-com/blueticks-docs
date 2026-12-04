import { RootProvider } from 'fumadocs-ui/provider/next';
import './global.css';
import type { Metadata } from 'next';
import { buildRootMetadata } from '@/lib/seo';
import { AnalyticsLoader } from '@/components/analytics-loader';
import { ConsentBanner } from '@/components/consent-banner';
import { LandingCapture } from '@/components/console/landing-capture';
import { ApiPlanTracker } from '@/components/console/api-plan-tracker';
// Self-hosted (bundled in the `geist` package) so builds never fetch fonts
// from Google and can't flake on the network (#1579).
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';

export const metadata: Metadata = buildRootMetadata();

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex flex-col min-h-screen font-sans" suppressHydrationWarning>
        {/* Debug gate: before hydration/paint, stamp html[data-bt-debug="true"]
            when the visitor opted in via localStorage. CSS in global.css keys
            off this attribute to reveal the otherwise-hidden Suno API section
            (sidebar folder + pages). Inline + pre-hydration so there's no flash
            and no hydration mismatch (html already has suppressHydrationWarning). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(window.localStorage.getItem('bt-debug')==='true'){document.documentElement.setAttribute('data-bt-debug','true')}}catch(e){}})();`,
          }}
        />
        {/* Attribution capture runs regardless of consent (op rule 11-24). */}
        <LandingCapture />
        <ApiPlanTracker />
        <RootProvider>{children}</RootProvider>
        {/* GA4 loads only after analytics consent (the shared bt_consent cookie). */}
        <AnalyticsLoader />
        <ConsentBanner />
      </body>
    </html>
  );
}
