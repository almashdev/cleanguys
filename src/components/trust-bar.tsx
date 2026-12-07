import { ShieldCheck, Building2, Calendar } from "lucide-react"
import { QUOTE_COPY } from "@/features/client/quote-copy"

const trustItems = [
  {
    icon: ShieldCheck,
    text: QUOTE_COPY.trust[0],
  },
  {
    icon: Building2,
    text: QUOTE_COPY.trust[1],
  },
  {
    icon: Calendar,
    text: QUOTE_COPY.trust[2],
  },
]

interface TrustBarProps {
  variant?: "light" | "dark"
}

export function TrustBar({ variant = "light" }: TrustBarProps) {
  return (
    <div
      className={`relative z-10 ${
        variant === "light" ? "bg-background" : "bg-foreground"
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row justify-center items-center gap-6 sm:gap-12 py-6">
          {trustItems.map((item, index) => (
            <div key={index} className="flex items-center gap-3">
              <item.icon
                className={`h-6 w-6 ${
                  variant === "light" ? "text-primary" : "text-primary"
                }`}
              />
              <span
                className={`text-lg font-medium ${
                  variant === "light" ? "text-foreground" : "text-background"
                }`}
              >
                {item.text}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
