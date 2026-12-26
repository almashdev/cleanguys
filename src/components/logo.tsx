import Image from "next/image"

interface LogoProps {
  variant?: "light" | "dark"
  className?: string
}

export function Logo({ variant = "light", className }: LogoProps) {
  const src =
    variant === "dark"
      ? "/logo-on-dark.webp"
      : "/logo-on-light.webp"

  return (
    <Image
      src={src}
      alt="CleanGuys"
      width={427}
      height={160}
      className={className}
      style={{ width: "auto" }}
      priority
    />
  )
}

export function HouseIcon({
  variant = "light",
  className,
}: {
  variant?: "light" | "dark" | "teal"
  className?: string
}) {
  const src =
    variant === "dark"
      ? "/logo-on-dark.webp"
      : "/logo-on-light.webp"

  return (
    <Image
      src={src}
      alt="CleanGuys"
      width={427}
      height={160}
      className={className}
      style={{ width: "auto" }}
    />
  )
}
