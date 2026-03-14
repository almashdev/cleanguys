const TEAL = "#009B9B"

interface LogoProps {
  variant?: "light" | "dark"
  className?: string
}

/**
 * Full horizontal logo: house icon + CLEANGUYS.ca text
 * variant="light" → black lines (for white/light backgrounds)
 * variant="dark"  → white lines (for dark backgrounds)
 */
export function Logo({ variant = "light", className }: LogoProps) {
  const fg = variant === "dark" ? "#FFFFFF" : "#000000"

  return (
    <svg
      viewBox="0 0 460 130"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="CleanGuys"
    >
      {/* House: outer walls + roof */}
      <path
        d="M10 124 L10 60 L60 6 L110 60 L110 124"
        stroke={fg}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Left inner pillar */}
      <line x1="36" y1="124" x2="36" y2="77" stroke={fg} strokeWidth="8" strokeLinecap="round" />
      {/* Right inner pillar */}
      <line x1="84" y1="124" x2="84" y2="77" stroke={fg} strokeWidth="8" strokeLinecap="round" />
      {/* Teal heart */}
      <path
        d="M60 115 C60 115 35 100 35 84 C35 73 44 67 53 73 C56 75 60 81 60 81 C60 81 64 75 67 73 C76 67 85 73 85 84 C85 100 60 115 60 115 Z"
        fill={TEAL}
      />

      {/* CLEAN */}
      <text
        x="128"
        y="68"
        style={{
          fontFamily: "var(--font-barlow), 'Barlow Condensed', 'Arial Narrow', sans-serif",
          fontWeight: 700,
          fontSize: 68,
        }}
      >
        <tspan fill={TEAL}>C</tspan>
        <tspan fill={fg}>LEAN</tspan>
      </text>

      {/* GUYS.ca */}
      <text
        x="128"
        y="126"
        style={{
          fontFamily: "var(--font-barlow), 'Barlow Condensed', 'Arial Narrow', sans-serif",
          fontWeight: 700,
          fontSize: 68,
        }}
      >
        <tspan fill={TEAL}>G</tspan>
        <tspan fill={fg}>UYS</tspan>
        <tspan fill={fg} style={{ fontSize: 44 }}>.ca</tspan>
      </text>
    </svg>
  )
}

/**
 * Standalone house + heart icon (no text)
 * variant="light"  → black lines + teal heart (light backgrounds)
 * variant="dark"   → white lines + teal heart (dark backgrounds)
 * variant="teal"   → all teal (for colorful accent use)
 */
export function HouseIcon({
  variant = "light",
  className,
}: {
  variant?: "light" | "dark" | "teal"
  className?: string
}) {
  const fg = variant === "dark" ? "#FFFFFF" : variant === "teal" ? TEAL : "#000000"

  return (
    <svg
      viewBox="0 0 100 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="CleanGuys house icon"
    >
      {/* Outer walls + roof */}
      <path
        d="M8 103 L8 50 L50 5 L92 50 L92 103"
        stroke={fg}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Left inner pillar */}
      <line x1="30" y1="103" x2="30" y2="63" stroke={fg} strokeWidth="6.5" strokeLinecap="round" />
      {/* Right inner pillar */}
      <line x1="70" y1="103" x2="70" y2="63" stroke={fg} strokeWidth="6.5" strokeLinecap="round" />
      {/* Teal heart */}
      <path
        d="M50 96 C50 96 29 83 29 70 C29 61 37 56 44 61 C47 63 50 68 50 68 C50 68 53 63 56 61 C63 56 71 61 71 70 C71 83 50 96 50 96 Z"
        fill={TEAL}
      />
    </svg>
  )
}
