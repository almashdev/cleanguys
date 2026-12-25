"use client"

import { useState, useEffect, type CSSProperties } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Logo } from "@/components/logo"
import { NavSearch } from "@/features/search/NavSearch"
import { SiteMenu } from "@almash/kit/site-menu"
import { MENU } from "./menu"

const menuVars = { "--sm-fg": "var(--foreground)", "--sm-hover": "var(--primary)", "--sm-panel-bg": "var(--popover)", "--sm-panel-fg": "var(--popover-foreground)", "--sm-border": "var(--border)", "--sm-gap": "1.75rem", "--sm-size": "1.0625rem" } as CSSProperties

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

  return (
    <header
      className={cn(
        // solid on every page: the logo and the links read the same over a light or a dark top
        "fixed top-0 left-0 right-0 z-50 border-b border-border bg-background/95 backdrop-blur-sm transition-shadow duration-300",
        isScrolled && "shadow-md"
      )}
    >
      <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-20 items-center justify-between">
          {/* Logo */}
          <Link href="/" onClick={handleLinkClick} aria-label="CleanGuys home" className="flex min-h-11 items-center">
            <Logo className="h-10 w-auto" />
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:block" style={menuVars}>
            <SiteMenu items={MENU} />
          </div>

          <div className="flex items-center gap-2">
          <NavSearch />
          {/* Desktop CTA */}
          <div className="hidden lg:block">
            <Button asChild size="lg" className="text-lg font-semibold px-6">
              <Link href={pathname === "/" ? "#quote" : "/quote"}>
                Get a Free Estimate
              </Link>
            </Button>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            className="lg:hidden p-3 -mr-3 min-h-12 min-w-12 flex items-center justify-center"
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
        </div>

        {/* Mobile Navigation */}
        {isOpen && (
          <div className="lg:hidden bg-background border-t border-border">
            <div className="py-4 space-y-1">
              <div className="px-4" style={menuVars}>
                <SiteMenu items={MENU} variant="stack" onNavigate={handleLinkClick} />
              </div>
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
