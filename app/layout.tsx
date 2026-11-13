import type { Metadata, Viewport } from "next"
import { DM_Sans, Barlow_Condensed } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import "./globals.css"
import { Navbar } from "@/components/navbar"
import { Footer } from "@/components/footer"

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
})

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-barlow",
  display: "swap",
})

export const metadata: Metadata = {
  title: {
    default: "CleanGuys | Exterior Property Services in Toronto & the GTA",
    template: "%s | CleanGuys",
  },
  description:
    "Professional exterior property services in Toronto and the Greater Toronto Area. Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, and junk removal for homes and businesses. Serving the GTA since 2018.",
  keywords: [
    "exterior property services",
    "window cleaning Toronto",
    "gutter cleaning GTA",
    "pressure washing Toronto",
    "driveway sealing",
    "landscaping Toronto",
    "snow removal GTA",
    "junk removal Toronto",
    "CleanGuys",
  ],
  applicationName: "CleanGuys",
  authors: [{ name: "CleanGuys" }],
  creator: "CleanGuys",
  publisher: "CleanGuys",
  category: "Home Services",
  metadataBase: new URL("https://cleanguys.ca"),
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-light-32x32.png", sizes: "32x32", media: "(prefers-color-scheme: light)" },
      { url: "/icon-dark-32x32.png", sizes: "32x32", media: "(prefers-color-scheme: dark)" },
    ],
    apple: "/apple-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_CA",
    url: "https://cleanguys.ca",
    siteName: "CleanGuys",
    title: "CleanGuys | Exterior Property Services in Toronto & the GTA",
    description:
      "Professional exterior property services in Toronto and the GTA. Window cleaning, gutter cleaning, pressure washing, and more. Serving the GTA since 2018.",
    images: [
      {
        url: "/images/hero-bg.jpg",
        width: 1200,
        height: 630,
        alt: "CleanGuys - Exterior Property Services",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CleanGuys | Exterior Property Services in Toronto & the GTA",
    description:
      "Professional exterior property services in Toronto and the GTA. Serving the GTA since 2018.",
    images: ["/images/hero-bg.jpg"],
  },
  icons: {
    icon: "/cleanguys black transparent.png",
    apple: "/cleanguys black transparent.png",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
}

export const viewport: Viewport = {
  themeColor: "#009B9B",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${barlowCondensed.variable}`}>
      <body className="font-sans antialiased">
        <Navbar />
        <main>{children}</main>
        <Footer />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
