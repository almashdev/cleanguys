import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { TrustBar } from "@/components/trust-bar"
import { HouseIcon } from "@/components/logo"

export function HeroSection() {
  return (
    <section className="relative min-h-[90vh] flex flex-col justify-center">
      {/* Background Image */}
      <div className="absolute inset-0 z-0">
        <Image
          src="/images/hero-bg.jpg"
          alt="Professional pressure washing service"
          fill
          className="object-cover"
          priority
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-foreground/70" />
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-32 md:py-40">
        <div className="max-w-4xl">
          {/* House Icon accent */}
          <HouseIcon className="h-20 w-auto mb-6 opacity-90" variant="dark" />

          {/* Badge */}
          <div className="inline-block mb-6">
            <span className="bg-primary/20 text-primary-foreground border border-primary/30 px-4 py-2 rounded-full text-lg font-medium">
              Serving the GTA Since 2018
            </span>
          </div>

          {/* Headline */}
          <h1 className="font-heading text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-bold text-background leading-[1.1] tracking-tight text-balance">
            Exterior Property Services You Can Count On
          </h1>

          {/* Subheadline */}
          <p className="mt-8 text-xl sm:text-2xl text-background/90 leading-relaxed max-w-3xl text-pretty">
            Window cleaning, gutter cleaning, pressure washing, driveway
            sealing, landscaping, and snow removal — for homes and businesses
            across Toronto and the GTA.
          </p>

          {/* CTAs */}
          <div className="mt-10 flex flex-col sm:flex-row gap-4">
            <Button
              asChild
              size="lg"
              className="text-xl font-semibold px-8 py-7 min-h-14"
            >
              <Link href="#quote">Get a Free Estimate</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="text-xl font-semibold px-8 py-7 min-h-14 bg-transparent text-background border-background hover:bg-background hover:text-foreground"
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
