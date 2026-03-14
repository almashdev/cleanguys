import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { TrustBar } from "@/components/trust-bar"
import { HouseIcon } from "@/components/logo"

export function HeroSection() {
  return (
    <section className="relative min-h-[100dvh] sm:min-h-[90vh] flex flex-col justify-center">
      {/* Background Image */}
      <div className="absolute inset-0 z-0">
        <Image
          src="/images/hero-bg.jpg"
          alt="Professional pressure washing service"
          fill
          className="object-cover"
          priority
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 100vw, 100vw"
        />
        <div className="absolute inset-0 bg-foreground/70" />
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-24 sm:py-28 md:py-32 lg:py-40">
        <div className="max-w-4xl">
          {/* House Icon accent */}
          <HouseIcon className="h-14 sm:h-20 w-auto mb-5 sm:mb-6 opacity-90" variant="dark" />

          {/* Badge */}
          <div className="inline-block mb-5 sm:mb-6">
            <span className="bg-primary/20 text-primary-foreground border border-primary/30 px-3 sm:px-4 py-2 rounded-full text-base sm:text-lg font-medium">
              Serving the GTA Since 2018
            </span>
          </div>

          {/* Headline */}
          <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl lg:text-8xl font-bold text-background leading-[1.1] tracking-tight text-balance">
            Exterior Property Services You Can Count On
          </h1>

          {/* Subheadline */}
          <p className="mt-6 sm:mt-8 text-lg sm:text-xl md:text-2xl text-background/90 leading-relaxed max-w-3xl text-pretty">
            Window cleaning, gutter cleaning, pressure washing, driveway
            sealing, landscaping, and snow removal — for homes and businesses
            across Toronto and the GTA.
          </p>

          {/* CTAs */}
          <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row gap-3 sm:gap-4">
            <Button
              asChild
              size="lg"
              className="text-lg sm:text-xl font-semibold px-8 py-6 sm:py-7 min-h-14"
            >
              <Link href="#quote">Get a Free Estimate</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="text-lg sm:text-xl font-semibold px-8 py-6 sm:py-7 min-h-14 bg-transparent text-background border-background hover:bg-background hover:text-foreground"
            >
              <Link href="#services">View Our Services</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Trust Bar */}
      <TrustBar />
    </section>
  )
}
