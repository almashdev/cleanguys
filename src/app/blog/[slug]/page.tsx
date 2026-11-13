import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Calendar, ArrowLeft } from "lucide-react"

interface BlogPost {
  id: number
  title: string
  slug: string
  excerpt: string
  content_html: string
  featured_image_url: string | null
  og_image: string | null
  meta_description: string | null
  published_at: string
  post_url: string
}

interface PageProps {
  params: Promise<{ slug: string }>
}

async function getPost(slug: string): Promise<BlogPost | null> {
  try {
    const res = await fetch(
      `https://almash.ca/api/blogs?source=cleanguys&slug=${encodeURIComponent(slug)}`,
      { next: { revalidate: 3600 } }
    )
    if (!res.ok) return null
    const data = await res.json()
    if (Array.isArray(data)) return data[0] ?? null
    return data.post ?? data.data ?? data ?? null
  } catch {
    return null
  }
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-CA", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const post = await getPost(slug)

  if (!post) {
    return { title: "Post Not Found | CleanGuys" }
  }

  const description = post.meta_description ?? post.excerpt ?? undefined
  const ogImage = post.og_image ?? post.featured_image_url ?? undefined

  return {
    title: `${post.title} | CleanGuys`,
    description,
    alternates: {
      canonical: `https://cleanguys.ca/blog/${post.slug}`,
    },
    openGraph: {
      title: post.title,
      description,
      url: `https://cleanguys.ca/blog/${post.slug}`,
      type: "article",
      publishedTime: post.published_at,
      ...(ogImage && {
        images: [{ url: ogImage, width: 1200, height: 630, alt: post.title }],
      }),
    },
  }
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params
  const post = await getPost(slug)

  if (!post) {
    notFound()
  }

  return (
    <div className="pt-20">
      {/* Hero */}
      {post.featured_image_url ? (
        <section className="relative pt-32 pb-20 md:pt-40 md:pb-28">
          <div className="absolute inset-0 z-0">
            <Image
              src={post.featured_image_url}
              alt={post.title}
              fill
              className="object-cover"
              priority
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-foreground/70" />
          </div>
          <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 text-background/80 mb-6">
              <Calendar className="h-5 w-5 flex-shrink-0" />
              <time dateTime={post.published_at} className="text-lg">
                {formatDate(post.published_at)}
              </time>
            </div>
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl font-bold text-background leading-tight">
              {post.title}
            </h1>
            {post.excerpt && (
              <p className="mt-6 text-xl text-background/90 max-w-3xl">
                {post.excerpt}
              </p>
            )}
          </div>
        </section>
      ) : (
        <section className="py-20 md:py-28 bg-secondary">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 text-muted-foreground mb-6">
              <Calendar className="h-5 w-5 flex-shrink-0" />
              <time dateTime={post.published_at} className="text-lg">
                {formatDate(post.published_at)}
              </time>
            </div>
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl font-bold text-secondary-foreground leading-tight">
              {post.title}
            </h1>
            {post.excerpt && (
              <p className="mt-4 text-xl text-muted-foreground max-w-3xl">
                {post.excerpt}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Content */}
      <section className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-lg text-muted-foreground hover:text-primary transition-colors mb-12"
          >
            <ArrowLeft className="h-5 w-5" />
            Back to Blog
          </Link>

          <div
            className="blog-prose"
            dangerouslySetInnerHTML={{ __html: post.content_html }}
          />

          {/* Bottom CTA */}
          <div className="mt-16 pt-12 border-t border-border">
            <div className="bg-secondary rounded-2xl p-8 text-center">
              <h2 className="font-heading text-3xl font-bold text-secondary-foreground mb-3">
                Ready to Book a Service?
              </h2>
              <p className="text-xl text-muted-foreground mb-6">
                Get a free estimate for any exterior property service in Toronto
                and the GTA.
              </p>
              <Link
                href="/quote"
                className="inline-flex items-center justify-center bg-primary text-primary-foreground text-xl font-semibold px-8 py-4 rounded-lg hover:bg-primary/90 transition-colors min-h-14"
              >
                Get a Free Estimate
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: post.title,
            description: post.meta_description ?? post.excerpt,
            datePublished: post.published_at,
            author: {
              "@type": "Organization",
              name: "CleanGuys",
              url: "https://cleanguys.ca",
            },
            publisher: {
              "@type": "Organization",
              name: "CleanGuys",
              url: "https://cleanguys.ca",
            },
            url: `https://cleanguys.ca/blog/${post.slug}`,
            ...(post.og_image || post.featured_image_url
              ? {
                  image: post.og_image ?? post.featured_image_url,
                }
              : {}),
          }),
        }}
      />
    </div>
  )
}
