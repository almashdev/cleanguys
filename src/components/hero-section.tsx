import Link from "next/link"
import { Button } from "@/components/ui/button"
import { TrustBar } from "@/components/trust-bar"
import { HeroMark } from "@/features/home/HeroMark"
import { WashReveal } from "@/components/wash-reveal"
import { HERO } from "@/features/site-pages/copy"

// Home hero: copy on the left, a self-washing before/after on the right (one column on a phone, copy first). Light, so the
// top bar's dark links always read. Motion is the shared fx kit (rise, float), off with reduced motion.
const POINTS = HERO.points

export function HeroSection() {
  return (
    <section className="cgh" aria-labelledby="hero-title">
      <span className="cgh__bubble cgh__bubble--a fx-float" aria-hidden="true" style={{ ["--i" as string]: 0 }} />
      <span className="cgh__bubble cgh__bubble--b fx-float" aria-hidden="true" style={{ ["--i" as string]: 1 }} />
      <span className="cgh__bubble cgh__bubble--c fx-float" aria-hidden="true" style={{ ["--i" as string]: 2 }} />
      <div className="cgh__grid mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="cgh__copy">
          <HeroMark className="cgh__mark fx-rise" stroke="#0f1f1f" />
          <p className="cgh__chip fx-rise" style={{ ["--i" as string]: 1 }}>{HERO.chip}</p>
          <h1 id="hero-title" className="cgh__title fx-rise" style={{ ["--i" as string]: 2 }}>
            {HERO.titleLead} <span className="cgh__count">{HERO.titleAccent}</span>
          </h1>
          <p className="cgh__lead fx-rise" style={{ ["--i" as string]: 3 }}>
            {HERO.lead}
          </p>
          <div className="cgh__cta fx-rise" style={{ ["--i" as string]: 4 }}>
            <Button asChild size="lg" className="cgh__btn fx-press">
              <Link href="#quote">{HERO.estimate}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="cgh__btn fx-press bg-transparent">
              <Link href="#services">{HERO.services}</Link>
            </Button>
          </div>
          <ul className="cgh__points fx-rise" style={{ ["--i" as string]: 5 }}>
            {POINTS.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
        <div className="cgh__visual fx-rise" style={{ ["--i" as string]: 3 }}>
          <WashReveal src={HERO.washImage} alt={HERO.washAlt} />
          <p className="cgh__hint">{HERO.washHint}</p>
        </div>
      </div>
      <TrustBar />
    </section>
  )
}
