import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

interface QuoteRequest {
  name: string
  phone: string
  email: string
  propertyType: string
  service: string
  address?: string
  message?: string
  honeypot?: string
}

export async function POST(request: NextRequest) {
  const { Resend } = await import("resend")
  const resend = new Resend(process.env.RESEND_API_KEY)
  try {
    const body: QuoteRequest = await request.json()

    // Honeypot check - if filled, it's likely a bot
    if (body.honeypot) {
      return NextResponse.json({ success: true })
    }

    // Validate required fields
    if (!body.name || !body.phone || !body.email || !body.propertyType || !body.service) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      )
    }

    // Format the email content
    const emailContent = `
New Quote Request from CleanGuys Website

Contact Information:
--------------------
Name: ${body.name}
Phone: ${body.phone}
Email: ${body.email}

Property Details:
-----------------
Property Type: ${body.propertyType}
Service Needed: ${body.service}
${body.address ? `Address: ${body.address}` : "Address: Not provided"}

${body.message ? `Additional Details:\n-----------------\n${body.message}` : ""}

---
This request was submitted via the CleanGuys website contact form.
    `.trim()

    // Send email via Resend
    const { error } = await resend.emails.send({
      from: "CleanGuys Website <noreply@cleanguys.ca>",
      to: ["info@cleanguys.ca"],
      replyTo: body.email,
      subject: `New Quote Request: ${body.service} - ${body.name}`,
      text: emailContent,
    })

    if (error) {
      console.error("Resend error:", error)
      return NextResponse.json(
        { error: "Failed to send email" },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Quote API error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
