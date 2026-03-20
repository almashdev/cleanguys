"use client"

import { useState } from "react"
import { Phone, MessageCircle } from "lucide-react"
import { HouseIcon } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

const serviceOptions = [
  "Window Cleaning",
  "Gutter Cleaning",
  "Pressure Washing",
  "Driveway Sealing",
  "Landscaping",
  "Snow Removal",
  "Junk Removal",
  "Multiple Services",
  "Not Sure",
]

interface QuoteFormProps {
  defaultPropertyType?: "residential" | "commercial"
  standalone?: boolean
}

export function QuoteForm({
  defaultPropertyType,
  standalone = false,
}: QuoteFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [propertyType, setPropertyType] = useState<string>(
    defaultPropertyType || "residential"
  )

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setIsSubmitting(true)
    setError(null)

    const formData = new FormData(e.currentTarget)
    const data = {
      name: formData.get("name") as string,
      phone: formData.get("phone") as string,
      email: formData.get("email") as string,
      propertyType: formData.get("propertyType") as string,
      service: formData.get("service") as string,
      address: formData.get("address") as string,
      message: formData.get("message") as string,
      honeypot: formData.get("website") as string,
    }

    // Honeypot check
    if (data.honeypot) {
      setIsSubmitting(false)
      return
    }

    try {
      const response = await fetch("https://almash.ca/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          phone: data.phone,
          inquiry: data.message,
          source: "cleanguys",
          form_data: {
            propertyType: data.propertyType,
            service: data.service,
            address: data.address,
          },
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to submit form")
      }

      setIsSuccess(true)
    } catch {
      setError("Something went wrong. Please try again or call us directly.")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isSuccess) {
    return (
      <section id="quote" className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="bg-primary/10 border border-primary/20 rounded-2xl p-12 text-center">
            <h3 className="font-heading text-3xl md:text-4xl font-bold text-foreground mb-4">
              Thanks for Your Request!
            </h3>
            <p className="text-xl text-muted-foreground">
              We received your request and will be in touch within 1 business
              day.
            </p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section id="quote" className="py-20 md:py-28 bg-background">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-12">
          <HouseIcon className="h-14 w-auto mx-auto mb-5" variant="teal" />
          <h2 className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
            Get Your Free Estimate
          </h2>
          <p className="text-xl md:text-2xl text-muted-foreground">
            Fill out the form and we&apos;ll get back to you within 1 business
            day.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Form */}
          <div className="lg:col-span-2">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Honeypot */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input
                  type="text"
                  id="website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              {/* Name */}
              <div>
                <Label htmlFor="name" className="text-lg font-medium mb-2 block">
                  Full Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="text"
                  id="name"
                  name="name"
                  required
                  className="text-lg py-6"
                  placeholder="Your full name"
                />
              </div>

              {/* Phone */}
              <div>
                <Label htmlFor="phone" className="text-lg font-medium mb-2 block">
                  Phone Number <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="tel"
                  id="phone"
                  name="phone"
                  required
                  className="text-lg py-6"
                  placeholder="(416) 555-0123"
                />
              </div>

              {/* Email */}
              <div>
                <Label htmlFor="email" className="text-lg font-medium mb-2 block">
                  Email Address <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="email"
                  id="email"
                  name="email"
                  required
                  className="text-lg py-6"
                  placeholder="you@example.com"
                />
              </div>

              {/* Property Type */}
              <div>
                <Label className="text-lg font-medium mb-4 block">
                  Property Type <span className="text-destructive">*</span>
                </Label>
                <div className="flex gap-6">
                  <label className="flex items-center gap-3 cursor-pointer min-h-12">
                    <input
                      type="radio"
                      name="propertyType"
                      value="residential"
                      checked={propertyType === "residential"}
                      onChange={(e) => setPropertyType(e.target.value)}
                      className="w-6 h-6 text-primary"
                    />
                    <span className="text-lg">Residential</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer min-h-12">
                    <input
                      type="radio"
                      name="propertyType"
                      value="commercial"
                      checked={propertyType === "commercial"}
                      onChange={(e) => setPropertyType(e.target.value)}
                      className="w-6 h-6 text-primary"
                    />
                    <span className="text-lg">Commercial</span>
                  </label>
                </div>
              </div>

              {/* Service */}
              <div>
                <Label htmlFor="service" className="text-lg font-medium mb-2 block">
                  Service Needed <span className="text-destructive">*</span>
                </Label>
                <Select name="service" required>
                  <SelectTrigger className="text-lg py-6">
                    <SelectValue placeholder="Select a service" />
                  </SelectTrigger>
                  <SelectContent>
                    {serviceOptions.map((option) => (
                      <SelectItem
                        key={option}
                        value={option.toLowerCase().replace(/ /g, "-")}
                        className="text-lg py-3"
                      >
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Address */}
              <div>
                <Label htmlFor="address" className="text-lg font-medium mb-2 block">
                  Address / Service Location
                </Label>
                <Input
                  type="text"
                  id="address"
                  name="address"
                  className="text-lg py-6"
                  placeholder="123 Main Street, Toronto, ON"
                />
              </div>

              {/* Message */}
              <div>
                <Label htmlFor="message" className="text-lg font-medium mb-2 block">
                  Message / Additional Details
                </Label>
                <Textarea
                  id="message"
                  name="message"
                  rows={4}
                  className="text-lg"
                  placeholder="Tell us more about your project..."
                />
              </div>

              {/* Error */}
              {error && (
                <div className="bg-destructive/10 border border-destructive/20 text-destructive rounded-lg p-4 text-lg">
                  {error}
                </div>
              )}

              {/* Submit */}
              <Button
                type="submit"
                size="lg"
                className="w-full text-xl font-semibold py-7 min-h-16"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Sending..." : "Send My Request"}
              </Button>
            </form>
          </div>

          {/* Contact Info */}
          <div className="lg:col-span-1">
            <div className="bg-secondary rounded-2xl p-8 lg:sticky lg:top-28">
              <h3 className="font-heading text-2xl font-bold text-secondary-foreground mb-4">
                Prefer to Call?
              </h3>
              <p className="text-lg text-muted-foreground mb-6">
                We&apos;re happy to help. Give us a call and we&apos;ll discuss
                your project.
              </p>
              <a
                href="tel:+16475753377"
                className="flex w-full items-center justify-center gap-4 bg-primary text-primary-foreground rounded-xl p-6 hover:bg-primary/90 transition-colors min-h-14"
              >
                <Phone className="h-7 w-7" />
                <span className="text-2xl font-bold whitespace-nowrap">(647) 575-3377</span>
              </a>
              <a
                href="https://wa.me/16475753377"
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-4 bg-secondary text-secondary-foreground rounded-xl p-5 hover:bg-secondary/80 transition-colors min-h-14 mt-3"
              >
                <MessageCircle className="h-6 w-6" />
                <span className="text-xl font-semibold whitespace-nowrap">WhatsApp Us</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
