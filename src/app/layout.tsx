import "@almash/kit/fx/motion.css"
import type { Metadata, Viewport } from "next"
import localFont from "next/font/local"
import { headers } from "next/headers"
import { organization, website } from "@almash/kit/seo"
import "./globals.css"
import "@almash/kit/ui/button-motion.css"
import "@almash/kit/select/select.css"
import "@almash/kit/ui/pill.css"
import { ButtonMotion } from "@almash/kit/ui/button-motion"
import { SelectSearch } from "@almash/kit/select"
import "@/portable/motion/tokens.css"
import "@almash/kit/motion/motion.css"
import "@almash/kit/loader/loader.css"
import { MotionRuntime } from "@almash/kit/motion"
import { Amounts } from "@almash/kit/forms/amounts"
import { RouteProgress } from "@/components/loader/RouteProgress"
import { Navbar } from "@/components/navbar"
import { Footer } from "@/components/footer"
import { PublicOnly } from "@/features/portal/PublicOnly"
import { JsonLd } from "@/components/json-ld"
import { Beacon } from "@/features/track/Beacon"
import { RequestTray } from "@/features/uploads/RequestTray"
import { PublicChat } from "@/features/chat/PublicChat"
import { CookieNotice } from "@/features/track/CookieNotice"
import { Lens } from "@/features/track/Lens"
import { UnsentForms } from "@/features/forms/UnsentForms"
import { GameGate } from "@/features/games/GameGate"
import { StaleGuard } from "@almash/kit/client-error/StaleGuard"
import { ReportErrors } from '@/lib/client-error/ReportErrors';
import { pageMeta } from "@/lib/meta"
import { PAGES } from "@/lib/pages"
import { SITE, SITE_ORIGIN } from "@/lib/site"
import { facts } from "@/server/facts"
import { DomGuard } from '@/lib/client-error/DomGuard'
import { PartnerChrome } from '@/features/partner/Chrome'
import { partnerHost, partnerSeo, partnerSite } from '@/server/partner'
import { searchVerification } from '@almash/kit/seo'

// Self-hosted fonts (src/fonts, SIL Open Font License): no request leaves this site for a font.
const dmSans = localFont({ src: "../fonts/dm-sans-latin-wght-normal.woff2", weight: "100 1000", variable: "--font-dm-sans", display: "swap" })
const barlowCondensed = localFont({
  src: [
    { path: "../fonts/barlow-condensed-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/barlow-condensed-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/barlow-condensed-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/barlow-condensed-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-barlow", display: "swap",
})

const OWN_META: Metadata = {
  ...pageMeta(SITE, PAGES.home),
  metadataBase: new URL(SITE_ORIGIN), verification: searchVerification(process.env),
  applicationName: "CleanGuys",
  category: "Home Services",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-light-32x32.png", sizes: "32x32", media: "(prefers-color-scheme: light)" },
      { url: "/icon-dark-32x32.png", sizes: "32x32", media: "(prefers-color-scheme: dark)" },
    ],
    apple: "/apple-icon.png",
  },
}

// A partner site (0038) names itself and its own icon; nothing of CleanGuys is in its head.
export async function generateMetadata(): Promise<Metadata> {
  const p = await partnerSite()
  if (!p) return (await partnerHost()) ? { title: 'Not found', robots: { index: false, follow: false } } : OWN_META
  return { ...pageMeta(partnerSeo(p), { title: p.brand_name, description: p.tagline ?? `${p.brand_name}: exterior property services. Ask for a free quote online.`, path: '/' }),
    metadataBase: new URL(p.origin), applicationName: p.brand_name, icons: { icon: '/api/wl/logo' } }
}

// the portals' figures, lists and save statuses for the motion kit (@almash/kit/motion)
const MOTION_HOOKS = { counters: "[data-stat]", statuses: "[data-saved]" }

export const viewport: Viewport = { themeColor: "#009B9B", width: "device-width", initialScale: 1, maximumScale: 5, viewportFit: "cover" }

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // every page is rendered per request: the proxy gives each response its own script nonce, which Next reads from the
  // request (content-security-policy) and puts on its scripts. Cloudflare caches the public pages in front.
  await headers()
  // a partner host: the company's own chrome only (no CleanGuys menu, footer, games, beacon or structured data)
  if (await partnerHost()) {
    const p = await partnerSite()
    return (
      <html lang="en-CA" className={`${dmSans.variable} ${barlowCondensed.variable}`}>
        <head><DomGuard /></head>
        <body className="font-sans antialiased"><StaleGuard /><ReportErrors /><RouteProgress /><PartnerChrome site={p}>{children}</PartnerChrome><RequestTray /><MotionRuntime hooks={MOTION_HOOKS} /><ButtonMotion /><SelectSearch /><Amounts /></body>
      </html>
    )
  }
  const f = await facts()
  return (
    <html lang="en-CA" className={`${dmSans.variable} ${barlowCondensed.variable}`}>
      <head><DomGuard /></head>
      <body className="font-sans antialiased">
        <StaleGuard /><ReportErrors />
        {/* release 48 port: the teal bar and the page's skeleton the moment a link is tapped */}
        <RouteProgress />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[100] focus:rounded focus:bg-background focus:px-3 focus:py-2">Skip to the content</a>
        <PublicOnly><Navbar /></PublicOnly>
        <UnsentForms />
        <main id="main">{children}</main>
        <PublicOnly><Footer />{f.cookie_notice_on ? <CookieNotice /> : null}</PublicOnly>
        <RequestTray />
        <Beacon />
        {f.cookie_notice_on ? <Lens /> : null}
        <PublicOnly><PublicChat /><GameGate /></PublicOnly>
        <MotionRuntime hooks={MOTION_HOOKS} /><ButtonMotion /><SelectSearch /><Amounts />
        <JsonLd nodes={[
          organization(SITE, { description: PAGES.home.description, email: f.support_email, phone: f.support_phone, foundingYear: f.founded_year, address: { city: "Toronto", region: "ON", country: "CA" } }),
          website(SITE),
        ]} />
      </body>
    </html>
  )
}
