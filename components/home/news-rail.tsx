import Link from 'next/link'
import Image from 'next/image'
import type { ListingWithImages } from '@/lib/types/database'
import { ListingTitleCard } from '@/components/listings/listing-title-card'
import { formatEventRange } from '@/lib/listings/event-dates'

interface NewsRailProps {
  items: ListingWithImages[]
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'ahora'
  if (mins < 60) return `hace ${mins}m`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `hace ${hrs}h`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `hace ${days}d`
  return new Date(dateStr).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })
}

/**
 * News + events rail (2026-11-28): the homepage's fast lane.
 *
 * News and events live here — a horizontal-scrolling row at the top —
 * and leave the main feed, so the feed is the marketplace again.
 * The rail is prominence, not existence: news older than 48h and
 * past events drop out of the rail, but the articles stay live
 * forever on their detail pages and in search (the "Ver todas"
 * archive link below).
 *
 * Renders nothing when empty — 0px, like StoriesRail.
 */
export function NewsRail({ items }: NewsRailProps) {
  if (!items.length) return null

  return (
    <div className="border-b bg-white">
      <div className="container mx-auto px-4 py-3">
        {/* Header: plain label + link to the permanent archive */}
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
            Noticias y eventos
          </span>
          <Link
            href="/search?type=news"
            className="text-xs font-medium text-gray-500 hover:text-gray-900"
          >
            Ver todas
          </Link>
        </div>

        {/* Horizontal scrollable rail — compact headline cards */}
        <div className="flex gap-3 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          {items.map((item) => {
            const isEvent = item.listing_type === 'event'
            const primaryImage = item.images?.[0]?.image_url
            // Events show their date (what matters for an event),
            // news shows how fresh it is.
            const eventDate = isEvent
              ? formatEventRange(item.event_starts_at, item.event_ends_at)
              : null
            const meta = eventDate ?? timeAgo(item.created_at)
            const label = isEvent ? 'Evento' : item.category?.trim() || 'Noticia'

            return (
              <Link
                key={item.id}
                href={`/listings/${item.id}`}
                className="block flex-none w-64 rounded-xl border border-gray-200 bg-white overflow-hidden hover:border-gray-300"
              >
                {primaryImage ? (
                  <div className="relative aspect-video overflow-hidden bg-gray-100">
                    <Image
                      src={primaryImage}
                      alt={item.title}
                      fill
                      className="object-cover"
                      sizes="256px"
                    />
                  </div>
                ) : (
                  /* Photo-less news/event: designed title card in the
                     stored color, same as the feed card. */
                  <ListingTitleCard
                    title={item.title}
                    cardColor={item.card_color}
                    size="card"
                    className="aspect-video"
                  />
                )}
                <div className="px-3 py-2.5">
                  {/* Photo-less: the title already shows on the title
                      card above, so the body carries only the meta. */}
                  {primaryImage && (
                    <p className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2">
                      {item.title}
                    </p>
                  )}
                  <p className={`${primaryImage ? 'mt-1 ' : ''}text-xs text-gray-500 truncate`}>
                    {label} · {meta}
                  </p>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
