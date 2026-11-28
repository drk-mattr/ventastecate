import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { BadgeCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ListingImageGallery } from '@/components/listings/listing-image-gallery'
import { ListingTitleCard } from '@/components/listings/listing-title-card'
import { CommentSection } from '@/components/listings/comment-section'
import { ListingEngagementBar } from '@/components/listings/listing-engagement-bar'
import { ArticleViewTracker } from '@/components/listings/article-view-tracker'
import { FollowButton } from '@/components/user/follow-button'
import { StoreFollowButton } from '@/components/stores/store-follow-button'
import { ReporterBadge } from '@/components/user/reporter-badge'
import { isLocalReporter } from '@/lib/video/types'
import {
  newsLede,
  readingMinutes,
  splitSources,
  splitParagraphs,
  tagLinks,
  sourceDomain,
} from '@/lib/listings/article-helpers'
import type { ListingComment } from '@/lib/types/database'

/**
 * News article, Medium-style (v1, 2026-11-10). Scope: listing_type
 * === 'news' ONLY — products/events keep the marketplace detail in
 * app/listings/[id]/page.tsx. Server component; the only client
 * islands are the reused FollowButton, engagement bar and comments.
 *
 * Order is the same on all widths — this deliberately ends the
 * mobile hero-first reorder for news: an article opens with its
 * headline, like Medium.
 *
 *   tag pills → headline → byline → action row → hero → body →
 *   source footer → tagged business → action row → comments
 */
export interface NewsArticleListing {
  id: string
  title: string
  description: string
  /** AI-written subtitle (migration 063). Null → the article falls
      back to the opening-line lede. */
  subtitle?: string | null
  /** Article view count (migration 062). Shown only above 100;
      absent pre-062 → nothing renders. */
  views_count?: number | null
  category: string
  location: string
  city?: string | null
  card_color?: string | null
  status: string
  created_at: string
  images: { id: string; image_url: string; order_index: number }[]
  profile: {
    id: string
    username: string
    display_name: string
    avatar_url?: string | null
    bio?: string | null
    is_local_reporter?: boolean | null
  }
  store: {
    id: string
    slug: string
    name: string
    avatar_url?: string | null
    location?: string | null
    description?: string | null
    followers_count?: number | null
    // The store's owner, for the "Cuenta oficial" badge: the same
    // username === 'ventastecate' signal the profile branch uses,
    // applied to the owner instead of the author shape. The id is
    // for the self-follow hide (no Seguir button for the owner).
    owner?: { id: string; username: string } | null
  } | null
}

interface NewsArticleProps {
  listing: NewsArticleListing
  comments: ListingComment[]
  currentUserId: string | null
  isOwner: boolean
  likesCount: number
  savesCount: number
  /** Pre-built video block (native clip or link embed) from the page. */
  videoBlock: ReactNode
  /** Pre-built tagged-business card from the page. */
  taggedBusinessCard: ReactNode
  /** Server-computed follow state for the publishing entity, so the
      sidebar rail (desktop) and the byline Follow (mobile) start
      correct and stay in sync after a toggle + refresh. */
  initialIsFollowingStore?: boolean
  initialIsFollowingProfile?: boolean
}

export function NewsArticle({
  listing,
  comments,
  currentUserId,
  isOwner,
  likesCount,
  savesCount,
  videoBlock,
  taggedBusinessCard,
  initialIsFollowingStore = false,
  initialIsFollowingProfile = false,
}: NewsArticleProps) {
  const sortedImages = [...listing.images].sort((a, b) => a.order_index - b.order_index)
  const hasPhotos = sortedImages.length > 0
  const hasVideo = Boolean(videoBlock)
  // The title card carries the title, so the H1 is skipped only when
  // the hero IS a title card (no photos and no video). A video hero
  // still gets the headline above it.
  const isTitleCardHero = !hasPhotos && !hasVideo
  const isLostPost = listing.category === 'Objetos Perdidos'

  const { body, sources } = splitSources(listing.description)
  const paragraphs = splitParagraphs(body)
  // Dek (standfirst): an AI-written subtitle stored at post time
  // (migration 063) when one exists — a fresh line about the story,
  // not a restatement of the opening sentence. Falls back to the
  // article's own opening line when no subtitle was stored. Null
  // when the body is empty; the title-card hero shows no dek either.
  const storedSubtitle = listing.subtitle?.trim()
  const dek = storedSubtitle ? storedSubtitle : newsLede(body, 200)
  const minutes = readingMinutes(body)
  const tags = tagLinks(listing)
  const shortDate = new Date(listing.created_at).toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  // The publishing entity — whichever authored the post. The sidebar
  // rail (desktop) and the byline (mobile) both render from this.
  const entityName = listing.store?.name || listing.profile.display_name
  const entityAvatar = listing.store?.avatar_url || listing.profile.avatar_url
  const entityDescription = listing.store?.description || listing.profile.bio || null
  const entityHref = listing.store
    ? `/stores/${listing.store.slug}`
    : `/users/${listing.profile.username}`
  // "Cuenta oficial" for a store author: the same username signal
  // the profile branch uses, applied to the store's OWNER.
  const isOfficialStore = listing.store?.owner?.username === 'ventastecate'
  const showOfficialBadge = listing.store
    ? isOfficialStore
    : listing.profile.username === 'ventastecate'
  // One follow control per entity, rendered twice (rail on desktop,
  // byline on mobile) — the buttons sync via their initial prop
  // after a toggle + refresh.
  const followButton = listing.store ? (
    <StoreFollowButton storeId={listing.store.id} initialFollowing={initialIsFollowingStore} ownerId={listing.store.owner?.id} />
  ) : (
    <FollowButton profileId={listing.profile.id} initialIsFollowing={initialIsFollowingProfile} quiet />
  )

  const seBuscaStrip = isLostPost ? (
    <div className="absolute top-0 inset-x-0 z-[5] bg-red-600 px-3 py-1.5 text-center text-xs font-bold uppercase tracking-[0.2em] text-white">
      Se busca
    </div>
  ) : null

  return (
    <div className="lg:flex lg:justify-center lg:gap-12">
      {/* Publication sidebar — desktop rail, Medium pattern: the
          publishing entity's logo, name, brief description, Follow.
          The article column keeps its ~680px width; the rail sits
          beside it. Hidden below lg, where the byline carries the
          same content compactly instead. */}
      <aside className="hidden lg:block w-60 shrink-0">
        <div className="sticky top-24 flex flex-col items-start gap-3 pt-4">
          <div className="relative h-14 w-14 rounded-full bg-gray-200 flex items-center justify-center text-base font-semibold overflow-hidden shrink-0">
            {entityAvatar ? (
              <Image src={entityAvatar} alt={entityName} fill className="object-cover" />
            ) : (
              <span>{entityName[0].toUpperCase()}</span>
            )}
          </div>
          <div>
            <Link href={entityHref} className="text-sm font-semibold hover:underline">
              {entityName}
            </Link>
            {showOfficialBadge && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-gray-500 ml-2">
                <BadgeCheck className="h-3.5 w-3.5 text-orange-600" />
                Cuenta oficial
              </span>
            )}
          </div>
          {entityDescription && (
            <p className="text-xs text-gray-600 leading-relaxed line-clamp-3 max-w-[190px]">{entityDescription}</p>
          )}
          {followButton}
        </div>
      </aside>
      <article className="max-w-2xl mx-auto lg:mx-0 w-full flex flex-col">
      {/* Tag caps — derived only (category + place), each tappable
          to a filtered list. Quiet small caps, not pills: the
          headline owns the header. They replace the category Badge +
          "Noticia / Aviso" breadcrumb row. */}
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
          {tags.map((tag) => (
            <Link
              key={tag.href}
              href={tag.href}
              className="text-[9px] font-semibold uppercase tracking-[0.08em] text-gray-400 hover:text-gray-500"
            >
              {tag.label}
            </Link>
          ))}
        </div>
      )}

      {/* Headline — Newsreader (user, 2026-11-17): the serif
          news face, like the body below it. Centered, like a
          newspaper headline — the body below stays left-aligned.
          Room to breathe: wider gaps above (tags) and below
          (byline) than the body rhythm, and a size up at every
          breakpoint. */}
      {!isTitleCardHero && (
        <>
          <h1 className="font-news text-[32px] leading-[1.15] sm:text-[42px] md:text-[48px] font-bold text-gray-900 mb-6 text-center">
            {listing.title}
          </h1>
          {dek && (
            <p className="font-sans text-[15px] leading-relaxed sm:text-base text-gray-500 text-center mb-6">
              {dek}
            </p>
          )}
        </>
      )}

      {/* Byline — 26px avatar, name + badges, Follow, reading time,
          and the like / save / share actions. Mobile (2026-11-18):
          two tidy rows — avatar + two-line identity, then actions +
          Follow in a clean row aligned under the text — because the
          single-row crowding pushed "2026" onto its own line and
          let the bio run two truncated lines. Desktop (sm+): the
          original single row, unchanged. The title centers, the
          byline doesn't. The rail avatar (desktop, h-14) is
          untouched — that is the publication identity. Location
          left the byline: it lives in the place cap. */}
      <div className="flex flex-col gap-2 pb-4 sm:flex-row sm:items-center sm:gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 sm:flex-1">
          <div className="relative h-[26px] w-[26px] rounded-full bg-gray-200 flex items-center justify-center text-[10px] font-semibold overflow-hidden shrink-0">
            {listing.store?.avatar_url ? (
              <Image src={listing.store.avatar_url} alt={listing.store.name} fill className="object-cover" />
            ) : listing.profile.avatar_url ? (
              <Image src={listing.profile.avatar_url} alt={listing.profile.display_name} fill className="object-cover" />
            ) : (
              <span>{(listing.store?.name || listing.profile.display_name)[0].toUpperCase()}</span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            {listing.store ? (
              <span className="flex items-center gap-1.5 min-w-0">
                <Link href={`/stores/${listing.store.slug}`} className="text-sm font-semibold hover:underline truncate">
                  {listing.store.name}
                </Link>
                {isOfficialStore && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[11px] font-medium text-gray-500">
                    <BadgeCheck className="h-3.5 w-3.5 text-orange-600" />
                    Cuenta oficial
                  </span>
                )}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 min-w-0">
                <Link href={`/users/${listing.profile.username}`} className="text-sm font-semibold hover:underline truncate">
                  {listing.profile.display_name}
                </Link>
                {listing.profile.username === 'ventastecate' && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[11px] font-medium text-gray-500">
                    <BadgeCheck className="h-3.5 w-3.5 text-orange-600" />
                    Cuenta oficial
                  </span>
                )}
                {isLocalReporter(listing.profile) && (
                  <span className="shrink-0 whitespace-nowrap">
                    <ReporterBadge />
                  </span>
                )}
              </span>
            )}
            <p className="text-xs text-gray-500 mt-0.5 whitespace-nowrap">
              {minutes} min de lectura · {shortDate}
              {/* View count (migration 062): only once it clears
                  100 — below that the line stays exactly as it was. */}
              {listing.views_count != null && listing.views_count > 100 && (
                <> · {listing.views_count.toLocaleString('es-MX')} vistas</>
              )}
            </p>
            {/* The description lives in the rail on desktop (lg+),
                is hidden on phones, and shows compactly on tablets
                (sm–lg) where there is no rail. */}
            {entityDescription && (
              <p className="hidden sm:block lg:hidden text-xs text-gray-600 mt-1 line-clamp-2">{entityDescription}</p>
            )}
          </div>
        </div>
        {/* Like / save / share + Follow in their own row on mobile
            (aligned under the text column, pl-9), back in the byline
            row on sm+. The bar's 'byline' variant has no padding
            and no hairlines. */}
        <div className="flex items-center gap-4 pl-9 sm:pl-0 sm:shrink-0">
          <div className="shrink-0">
            <ListingEngagementBar
              listingId={listing.id}
              likesCount={likesCount}
              savesCount={savesCount}
              variant="byline"
            />
          </div>
          {/* Entity-aware Follow — the line-176 gate that suppressed
              Follow for store authors is gone: a store-authored post
              follows the store. Mobile only: on desktop the rail
              owns the Follow button. FollowButton returns null for
              the author themselves. */}
          <div className="lg:hidden shrink-0">{followButton}</div>
          {isOwner && (
            <Button asChild size="sm" variant="outline" className="shrink-0">
              <Link href={`/listings/${listing.id}/edit`}>Editar</Link>
            </Button>
          )}
        </div>
      </div>

      {/* Hero — video takes the slot when it exists (the clip is the
          lead media); photos follow below it as supporting media.
          Otherwise the gallery, or the title card when photo-less. */}
      {hasVideo && <div className="mb-6">{videoBlock}</div>}
      {hasPhotos ? (
        <div className="relative -mx-4 sm:mx-0 mb-6 rounded-none sm:rounded-xl overflow-hidden">
          {seBuscaStrip}
          <ListingImageGallery
            images={sortedImages}
            listingTitle={listing.title}
            isSold={listing.status === 'sold'}
            listingType="news"
          />
        </div>
      ) : !hasVideo ? (
        <div className="relative -mx-4 sm:mx-0 mb-6 rounded-none sm:rounded-xl overflow-hidden">
          {seBuscaStrip}
          <ListingTitleCard
            title={listing.title}
            cardColor={listing.card_color}
            size="hero"
            className="aspect-[16/9] rounded-none sm:rounded-xl"
          />
        </div>
      ) : null}

      {/* Article body — Fraunces serif at its true 400 weight
          (the 400 file is loaded in layout.tsx — without it the
          body fell back to 500 and read too heavy), softened to
          gray-800 instead of near-black. Real paragraphs, no
          heading or list syntax in v1: the body is plain text
          from the news canvas, and the renderer must not guess
          headings. */}
      <div className="font-forum font-normal text-lg leading-[1.8] sm:text-[19px] sm:leading-[1.7] text-gray-800">
        {paragraphs.map((p, i) => (
          <p key={i} className="mb-6 last:mb-0 whitespace-pre-wrap">
            {p}
          </p>
        ))}
      </div>

      {/* Sources card — the trailing "Fuentes:" block (or a single
          "Fuente:" line), split off the body and rendered as its own
          gray card: one row per source, outlet name on top and the
          full URL below it, the whole row linked. User-posted news
          has no sources: nothing renders. */}
      {sources.length > 0 && (
        <div className="mt-10 rounded-xl bg-gray-50 border border-gray-100 p-4 sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-400 mb-3">
            Fuentes
          </p>
          <ul className="space-y-3">
            {sources.map((src) => (
              <li key={src.url}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block hover:underline"
                >
                  <span className="block text-sm font-medium text-gray-900">{src.label}</span>
                  <span className="block text-xs text-gray-500 break-all">{src.url}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tagged business — index linkage, unchanged */}
      {taggedBusinessCard && <div className="mt-6">{taggedBusinessCard}</div>}

      {/* Action row, repeated (Medium pattern) */}
      <div className="mt-6">
        <ListingEngagementBar
          listingId={listing.id}
          likesCount={likesCount}
          savesCount={savesCount}
          variant="article"
        />
      </div>

      {/* Comment section */}
      <CommentSection
        listingId={listing.id}
        initialComments={comments}
        currentUserId={currentUserId}
      />

      {/* View beacon (migration 062): counts one view per viewer
          per day for this article. Fire-and-forget — a failed
          beacon never affects the page. */}
      <ArticleViewTracker listingId={listing.id} />
    </article>
    </div>
  )
}
