"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { Menu, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/#services", label: "Services" },
  { href: "/commercial", label: "Commercial" },
  { href: "/about", label: "About" },
  { href: "/#quote", label: "Contact" },
]

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10)
    }
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const handleLinkClick = () => {
    setIsOpen(false)
  }

  const getHref = (href: string) => {
    // If we're not on the homepage and the link is a hash link, prepend with /
    if (pathname !== "/" && href.startsWith("/#")) {
      return href
    }
    // If we're on the homepage and it's a hash link, just use the hash
    if (pathname === "/" && href.startsWith("/#")) {
      return href.replace("/", "")
    }
    return href
  }

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        isScrolled
          ? "bg-background/95 backdrop-blur-sm shadow-md"
          : "bg-transparent"
      )}
    >
      <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-20 items-center justify-between">
          {/* Logo */}
          <Link
            href="/"
            className="flex items-center"
            onClick={handleLinkClick}
          >
            <Image
              src={isScrolled ? "/cleanguys black transparent.png" : "/cleanguys white transparent.png"}
              alt="CleanGuys"
              width={160}
              height={48}
              className="h-12 w-auto"
              priority
            />
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex md:items-center md:gap-8">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={getHref(link.href)}
                className={cn(
                  "text-lg font-medium transition-colors hover:text-primary min-h-12 flex items-center",
                  pathname === link.href
                    ? "text-primary"
                    : isScrolled
                    ? "text-foreground"
                    : "text-foreground"
                )}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Desktop CTA */}
          <div className="hidden md:block">
            <Button asChild size="lg" className="text-lg font-semibold px-6">
              <Link href={pathname === "/" ? "#quote" : "/quote"}>
                Get a Free Estimate
              </Link>
            </Button>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            className="md:hidden p-3 -mr-3 min-h-12 min-w-12 flex items-center justify-center"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            aria-label={isOpen ? "Close menu" : "Open menu"}
          >
            {isOpen ? (
              <X className="h-7 w-7" />
            ) : (
              <Menu className="h-7 w-7" />
            )}
          </button>
        </div>

        {/* Mobile Navigation */}
        {isOpen && (
          <div className="md:hidden bg-background border-t border-border">
            <div className="py-4 space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={getHref(link.href)}
                  className={cn(
                    "block px-4 py-4 text-xl font-medium transition-colors hover:bg-secondary min-h-14",
                    pathname === link.href
                      ? "text-primary bg-secondary"
                      : "text-foreground"
                  )}
                  onClick={handleLinkClick}
                >
                  {link.label}
                </Link>
              ))}
              <div className="px-4 pt-4">
                <Button
                  asChild
                  size="lg"
                  className="w-full text-xl font-semibold py-6"
                >
                  <Link
                    href={pathname === "/" ? "#quote" : "/quote"}
                    onClick={handleLinkClick}
                  >
                    Get a Free Estimate
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  )
}
