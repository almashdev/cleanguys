// Reviews: links to where real reviews live. The site quotes no review and shows no star rating until reviews are
// synced from Google and HomeStars with their source (Admin > Settings > Reviews, a later release).
import { REVIEWS } from "@/features/site-pages/copy"
interface Props { googleUrl?: string; homestarsUrl?: string }

export function ReviewsSection({ googleUrl, homestarsUrl }: Props) {
  const links = [
    { label: REVIEWS.googleLabel, url: googleUrl || REVIEWS.googleDefault },
    { label: REVIEWS.homestarsLabel, url: homestarsUrl || REVIEWS.homestarsDefault },
  ]
  return (
    <section id="reviews" className="py-20 md:py-28 bg-secondary">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
        <h2 className="font-heading text-4xl md:text-5xl font-bold text-secondary-foreground mb-6">{REVIEWS.title}</h2>
        <p className="text-xl text-muted-foreground mb-10">{REVIEWS.lead}</p>
        <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
          {links.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center justify-center rounded-xl bg-primary px-8 text-lg font-semibold text-primary-foreground hover:bg-primary/90">
              {l.label}
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}
