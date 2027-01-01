import { MotionPauseToggle } from "@almash/kit/motion"
import Link from "next/link"
import { Phone, Mail, MessageCircle } from "lucide-react"
import { services } from "@/lib/services"
import { locations } from "@/lib/locations"
import { Logo } from "@/components/logo"
import { CookieSettingsLink } from "@/features/track/CookieNotice"

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/commercial", label: "Commercial" },
  { href: "/about", label: "About" },
  { href: "/quote", label: "Get a Quote" },
  { href: "/blog", label: "Blog" },
  { href: "/faq", label: "FAQ" },
  { href: "/answers", label: "Answers before you book" },
  { href: "/guide", label: "Client guide" },
  { href: "/contact", label: "Contact" },
  { href: "/careers", label: "Careers" },
  { href: "/become-a-subcontractor", label: "Become a subcontractor" },
]

export function Footer() {
  return (
    <footer className="bg-foreground text-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Main Footer Content */}
        <div className="py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
          {/* Brand Column */}
          <div className="lg:col-span-1">
            <Link href="/" aria-label="CleanGuys home">
              <Logo className="h-9 w-auto" variant="dark" />
            </Link>
            <p className="mt-4 text-lg text-background/80 leading-relaxed">
              Exterior Property Services for Homes & Businesses
            </p>
            <div className="mt-6 space-y-3">
              <a
                href="tel:+16475753377"
                className="flex items-center gap-3 text-lg hover:text-primary transition-colors min-h-12"
              >
                <Phone className="h-5 w-5 flex-shrink-0" />
                <span>(647) 575-3377</span>
              </a>
              <a
                href="https://wa.me/16475753377"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 text-lg hover:text-primary transition-colors min-h-12"
              >
                <MessageCircle className="h-5 w-5 flex-shrink-0" />
                <span>WhatsApp Us</span>
              </a>
              <a
                href="mailto:hello@cleanguys.ca"
                className="flex items-center gap-3 text-lg hover:text-primary transition-colors min-h-12"
              >
                <Mail className="h-5 w-5 flex-shrink-0" />
                <span>hello@cleanguys.ca</span>
              </a>
            </div>
          </div>

          {/* Navigation Column */}
          <div>
            <h2 className="font-heading text-xl font-semibold mb-6 uppercase tracking-wide">
              Navigation
            </h2>
            <ul className="space-y-3">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-lg text-background/80 hover:text-primary transition-colors min-h-12 inline-flex items-center"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services Column */}
          <div>
            <h2 className="font-heading text-xl font-semibold mb-6 uppercase tracking-wide">
              Services
            </h2>
            <ul className="space-y-3">
              {services.map((service) => (
                <li key={service.slug}>
                  <Link
                    href={`/services/${service.slug}`}
                    className="text-lg text-background/80 hover:text-primary transition-colors min-h-12 inline-flex items-center"
                  >
                    {service.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Locations Column */}
          <div>
            <h2 className="font-heading text-xl font-semibold mb-6 uppercase tracking-wide">
              Service Areas
            </h2>
            <ul className="space-y-3">
              {locations.slice(0, 6).map((location) => (
                <li key={location.slug}>
                  <Link
                    href={`/locations/${location.slug}`}
                    className="text-lg text-background/80 hover:text-primary transition-colors min-h-12 inline-flex items-center"
                  >
                    {location.city}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/#service-areas"
                  className="text-lg text-background underline hover:text-background/80 transition-colors min-h-12 inline-flex items-center"
                >
                  View All Areas
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-background/20 pt-8 pb-24 md:pb-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-lg text-background/70">
              Serving Toronto and the Greater Toronto Area since 2018
            </p>
            <p className="text-lg text-background/70">
              &copy; {new Date().getFullYear()} CleanGuys. All rights reserved.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-base text-background/70 md:justify-end">
            <Link href="/privacy" className="min-h-11 inline-flex items-center hover:text-primary">Privacy policy</Link>
            <Link href="/terms" className="min-h-11 inline-flex items-center hover:text-primary">Terms of use</Link>
            <Link href="/notes" className="min-h-11 inline-flex items-center hover:text-primary">Notes</Link>
            <CookieSettingsLink className="min-h-11 inline-flex items-center hover:text-primary" />
            <Link href="/sign-in" rel="nofollow" className="min-h-11 inline-flex items-center hover:text-primary">Sign in</Link>
            <MotionPauseToggle className="min-h-11 inline-flex items-center underline hover:text-primary" />
          </div>
        </div>
      </div>
    </footer>
  )
}
