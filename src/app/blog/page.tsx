import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Calendar } from "lucide-react"

export const metadata: Metadata = {
  title: "Blog | CleanGuys",
  description:
    "Tips, guides, and insights on exterior property maintenance for Toronto and GTA homeowners. Window cleaning, gutter care, pressure washing, and more.",
  alternates: {
    canonical: "https://cleanguys.ca/blog",
  },
  openGraph: {
    title: "Blog | CleanGuys",
    description:
      "Tips, guides, and insights on exterior property maintenance for Toronto and GTA homeowners.",
    url: "https://cleanguys.ca/blog",
  },
}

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

async function getPosts(): Promise<BlogPost[]> {
  try {
    const res = await fetch("https://almash.ca/api/blogs?source=cleanguys", {
      next: { revalidate: 3600 },
    })
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data) ? data : (data.posts ?? data.data ?? [])
  } catch {
    return []
  }
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-CA", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}

export default async function BlogPage() {
  const posts = await getPosts()

  return (
    <div className="pt-20">
      {/* Header */}
      <section className="py-20 md:py-28 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl font-bold text-secondary-foreground">
            Blog
          </h1>
          <p className="mt-4 text-xl text-muted-foreground max-w-2xl">
            Tips, guides, and insights on keeping your property looking its best
            in Toronto and the GTA.
          </p>
        </div>
      </section>

      {/* Posts Grid */}
      <section className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {posts.length === 0 ? (
            <p className="text-xl text-muted-foreground">
              No posts yet — check back soon.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {posts.map((post) => (
                <Link
                  key={post.id}
                  href={`/blog/${post.slug}`}
                  className="group flex flex-col bg-card border border-border rounded-2xl overflow-hidden hover:shadow-lg transition-shadow min-h-0"
                >
                  {post.featured_image_url && (
                    <div className="relative aspect-[16/9] w-full overflow-hidden">
                      <Image
                        src={post.featured_image_url}
                        alt={post.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                      />
                    </div>
                  )}
                  <div className="flex flex-col flex-1 p-6">
                    <div className="flex items-center gap-2 text-muted-foreground mb-3">
                      <Calendar className="h-4 w-4 flex-shrink-0" />
                      <time
                        dateTime={post.published_at}
                        className="text-base"
                      >
                        {formatDate(post.published_at)}
                      </time>
                    </div>
                    <h2 className="font-heading text-2xl font-bold text-card-foreground leading-tight mb-3 group-hover:text-primary transition-colors">
                      {post.title}
                    </h2>
                    {post.excerpt && (
                      <p className="text-lg text-muted-foreground leading-relaxed line-clamp-3 flex-1">
                        {post.excerpt}
                      </p>
                    )}
                    <span className="mt-4 inline-flex items-center text-lg font-semibold text-primary group-hover:text-primary/80 transition-colors">
                      Read more →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
