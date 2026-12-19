import type { Metadata, Viewport } from "next";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import LanguageToggle from "@/app/components/LanguageToggle";
import { LOCALES, LOCALE_STORAGE_KEY } from "@/lib/i18n/languages";
import CeremonyGround from "@/app/components/CeremonyGround";
import FireAtmosphere from "@/app/components/FireAtmosphere";
import CeremonyDrone from "@/app/components/CeremonyDrone";
import PresenceAtmosphere from "@/app/components/PresenceAtmosphere";
import HearthHour from "@/app/components/HearthHour";
import { ElderLogoMark } from "@/app/components/ElderLogo";
import { CeremonyFrame } from "@/app/components/Ornament";
import CrisisHelpLink from "@/app/components/CrisisHelpLink";
import AppWayfinding from "@/app/components/AppWayfinding";
import { ElderPresenceProvider } from "@/app/components/ElderPresence";

const intro = 'The Elder is an AI myth guide for personal reflection. Share what you are living through and receive a story to reflect on, not a prediction or diagnosis.';
function siteOrigin() {
  // On Vercel preview deployments, prefer the deployed preview hostname.
  const vercel = process.env.VERCEL_URL;
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const candidates = process.env.VERCEL_ENV === 'production' ? [configured, vercel && `https://${vercel}`] : [vercel && `https://${vercel}`, configured];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && !url.username && !url.password) return new URL(url.origin);
    } catch { /* leave invalid configuration out of metadata */ }
  }
  return new URL('https://the-elder.vercel.app');
}
export const metadata: Metadata = {
  metadataBase: siteOrigin(),
  title: 'The Elder | AI Myth Guide',
  description: intro,
  authors: [{ name: 'Temporal Bridges Institute' }],
  robots: 'index, follow',
  openGraph: {
    title: 'The Elder | AI Myth Guide', description: intro, type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'The Elder, AI myth guide.' }],
  },
  twitter: { card: 'summary_large_image', title: 'The Elder | AI Myth Guide', description: intro, images: ['/og-image.png'] },
};
export const viewport: Viewport = { themeColor: '#0a0806' };

// Runs before first paint. A returning seeker who chose another language gets
// <html lang> set immediately, and the page is held invisible (globals.css,
// html[data-i18n-pending]) until LanguageProvider has loaded that language's
// catalog, so they never see English flash first. The 2.5s timer is a
// safety net: if scripts fail, the page still appears. Built from LOCALES so it
// cannot drift from the list the app actually supports.
const LOCALE_BOOTSTRAP = `(function(){try{var m=${JSON.stringify(
  Object.fromEntries(LOCALES.map((l) => [l.code, l.htmlLang])),
)};var c=localStorage.getItem(${JSON.stringify(LOCALE_STORAGE_KEY)});if(c&&Object.prototype.hasOwnProperty.call(m,c)){var d=document.documentElement;d.lang=m[c];d.setAttribute('data-locale',c);if(c!=='en'){d.setAttribute('data-i18n-pending','');setTimeout(function(){d.removeAttribute('data-i18n-pending')},2500)}}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: LOCALE_BOOTSTRAP legitimately changes <html lang>
    // before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOCALE_BOOTSTRAP }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Was a CSS @import inside globals.css -- see the note there.
            Same URL, moved here so it's discovered on HTML parse instead
            of nested inside another CSS file's download+parse step. */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Inter:wght@400;500;600&family=Gentium+Plus:ital,wght@0,400;0,700;1,400;1,700&display=swap"
        />
        <link rel="preload" as="image" href="/og-image.png" />
      </head>
      <body>
        <LanguageProvider>
          <ElderPresenceProvider>
          {/* The persistent ground for the whole opening sequence -- mounted
              once here so the breath, front-door ask, age beat and
              lineage-select are one continuous room. See CeremonyGround. */}
          <CeremonyGround />
          {/* arrivalNudge lives on this one persistent instance only -- it is
              the fire behind the entry gate (BreathGate renders none of its
              own). The per-beat FireAtmosphere instances inside Threshold
              stay unset: the "someone just arrived" lean belongs to arrival,
              not to every later beat. */}
          <FireAtmosphere arrivalNudge />
          {/* The ceremonial drone, held under the whole ceremony (silent only for
              the fireside chat). Independent of the fire. See CeremonyDrone. */}
          <CeremonyDrone />
          {/* The room leans with the seeker's own hour of the day: light only,
              device-local, bounded. See HearthHour and lib/hearthHour.ts. */}
          <HearthHour />
          <PresenceAtmosphere />
          {/* Quiet gilded frame around the viewport -- see Ornament.tsx. */}
          <CeremonyFrame />
          {/* Persistent brand mark, every route -- small and low-opacity so
              it reads as a watermark, not a UI element competing for
              attention. Fixed above the ambient fire (zIndex 0-1) but
              below every full-bleed ceremony beat (BreathGate zIndex 100,
              LineageSelector 200, ShareableCard 1000) -- those already
              have their own eye/logo moments, so this is naturally
              covered by their own opaque/near-opaque backgrounds rather
              than needing its own show/hide logic. */}
          <div
            data-elder-watermark
            aria-hidden="true"
            style={{
              position: "fixed",
              top: 18,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 50,
              opacity: 0.4,
              pointerEvents: "none",
            }}
          >
            <ElderLogoMark width={30} />
          </div>
          <AppWayfinding />
          {children}
          {/* The language control, on every screen. After {children} in the DOM
              so Tab reaches it after the page's own controls (the portal door
              claims the first Tab on a cold open). See LanguageToggle.tsx. */}
          <LanguageToggle />
          <CrisisHelpLink persistent />
          </ElderPresenceProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
