import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { Eye } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import type { ListingWithImages } from '@/lib/types/database'
import { ListingTitleCard } from '@/components/listings/listing-title-card'
import { splitSources, sourceDomain, newsLede } from '@/lib/listings/article-helpers'
import { NEWS_CATEGORIES } from '@/lib/categories'

// Noticias front page (2026-12-26, Greg): conventional blog/news
// structure — highlighted top story + pair, a Top stories text
// module, then category sections in a card grid — replacing the
// marketplace search grid (filter sidebar, price/moneda controls,
// every story the same size) that /search?type=news used to be.
// References Greg picked: Al Jazeera's highlighted top, MSN's card
// grid + Top stories module. Same white background and fonts as
// the rest of the site; only the formatting structure is new.
// Mobile first: hero full-width, pair side by side, sections in a
// 2-col grid. Desktop rearranges the same blocks: hero two-thirds
// with the pair stacked right, grids 3–4 across.
//
// The whole region shows by default (Tecate + Tijuana + Ensenada +
// Rosarito…): the old archive quietly filtered to Tecate only, so
// the regional stories posted daily vanished from it. Place and
// category pills re-highlight the page from that slice.

export const metadata: Metadata = {
  title: 'Noticias de Tecate y la región',
  description:
    'Noticias de Tecate, Tijuana, Ensenada y Rosarito, con fuente en cada historia.',
}

const PLACES = ['Tecate', 'Tijuana', 'Ensenada', 'Rosarito']

// Stories carry their town in `city` when posted cleanly, but older
// ones only have it inside the free-text `location` — resolve both,
// same as the article tag pills.
function placeOf(item: ListingWithImages): string | null {
  const city = (item.city ?? '').trim()
  if (city) return PLACES.find((p) => city.toLowerCase().startsWith(p.toLowerCase())) ?? city
  const loc = (item.location ?? '').toLowerCase()
  return PLACES.find((p) => loc.includes(p.toLowerCase())) ?? null
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'ahora'
  if (mins < 60) return `hace ${mins} min`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `hace ${hrs} h`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `hace ${days} d`
  return new Date(dateStr).toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    timeZone: 'America/Tijuana',
  })
}

function sourceLabel(item: ListingWithImages): string | null {
  const { sources } = splitSources(item.description ?? '')
  if (!sources.length) return null
  return sourceDomain(sources[0].url).replace(/^www\./, '')
}

function dek(item: ListingWithImages): string | null {
  if (item.subtitle?.trim()) return item.subtitle.trim()
  const { body } = splitSources(item.description ?? '')
  return newsLede(body, 140)
}

function metaLine(item: ListingWithImages, withPlace = false): string {
  const parts = [sourceLabel(item), timeAgo(item.created_at)]
  if (withPlace && placeOf(item)) parts.push(placeOf(item)!)
  return parts.filter(Boolean).join(' · ')
}

function Photo({
  item,
  className,
  sizes,
}: {
  item: ListingWithImages
  className: string
  sizes: string
}) {
  const src = item.images?.[0]?.image_url
  if (!src) {
    return (
      <ListingTitleCard title={item.title} cardColor={item.card_color} size="card" className={className} />
    )
  }
  return (
    <div className={`relative overflow-hidden bg-gray-100 ${className}`}>
      <Image src={src} alt={item.title} fill className="object-cover" sizes={sizes} />
    </div>
  )
}

function Views({ item }: { item: ListingWithImages }) {
  if (!item.views_count) return null
  return (
    <span className="inline-flex items-center gap-1">
      <Eye className="h-3.5 w-3.5" />
      {item.views_count} vistas
    </span>
  )
}

// Blog-grid card (MSN pattern): photo, source · time, headline, views.
function NewsCard({ item }: { item: ListingWithImages }) {
  const hasPhoto = !!item.images?.[0]?.image_url
  return (
    <Link
      href={`/listings/${item.id}`}
      className="group block overflow-hidden rounded-xl border border-gray-200 bg-white hover:border-gray-300"
    >
      <Photo item={item} className="aspect-[16/10]" sizes="(max-width: 640px) 50vw, 320px" />
      <div className="p-3">
        <p className="text-[11px] text-gray-500">{metaLine(item)}</p>
        {hasPhoto && (
          <h4 className="font-news mt-1 text-[15px] font-bold leading-snug line-clamp-3 group-hover:underline">
            {item.title}
          </h4>
        )}
        <p className="mt-2 text-[11px] text-gray-400">
          <Views item={item} />
        </p>
      </div>
    </Link>
  )
}

function Section({
  title,
  href,
  items,
}: {
  title: string
  href?: string
  items: ListingWithImages[]
}) {
  if (!items.length) return null
  return (
    <section className="mt-8">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
        {href && (
          <Link href={href} className="text-xs font-medium text-gray-500 hover:text-gray-900">
            Ver todas →
          </Link>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map((item) => (
          <NewsCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  )
}

interface NoticiasProps {
  searchParams: Promise<{ lugar?: string; categoria?: string; ver?: string }>
}

export default async function Noticias({ searchParams }: NoticiasProps) {
  const { lugar, categoria, ver } = await searchParams
  const place = PLACES.find((p) => p.toLowerCase() === (lugar ?? '').toLowerCase()) ?? null
  const category = NEWS_CATEGORIES.includes(categoria ?? '') ? categoria! : null
  const limit = Math.min(96, Math.max(24, parseInt(ver ?? '24', 10) || 24))

  const supabase = await createClient()
  const { data } = await supabase
    .from('listings')
    .select('*, images:listing_images( id, image_url, order_index )')
    .eq('status', 'active')
    .eq('listing_type', 'news')
    .order('created_at', { ascending: false })
    .limit(120)
  const all = (data ?? []) as unknown as ListingWithImages[]
  const filtered = all
    .filter((l) => !place || placeOf(l) === place)
    .filter((l) => !category || (l.category ?? '').trim() === category)
    .slice(0, limit)

  // Local stays the front page: on the unfiltered view the hero,
  // pair, and Top stories come from local/regional stories only;
  // Deportes/Nacional/Mundo render as their own sections below.
  const WIDE = ['Deportes', 'Nacional', 'Mundo']
  const isWide = (l: ListingWithImages) => WIDE.includes((l.category ?? '').trim())
  const front = !place && !category ? filtered.filter((l) => !isWide(l)) : filtered
  const [hero, ...rest] = front
  const pair = rest.slice(0, 2)
  const topStories = rest.slice(2, 6)
  const pool = rest.slice(6)

  // Category sections only on the unfiltered front page; a filtered
  // view is already one slice, so it goes straight to the grid.
  const unfiltered = !place && !category
  const used = new Set<string>()
  const take = (items: ListingWithImages[], n: number) => {
    const out: ListingWithImages[] = []
    for (const item of items) {
      if (out.length >= n) break
      if (used.has(item.id)) continue
      used.add(item.id)
      out.push(item)
    }
    return out
  }
  const seguridad = unfiltered
    ? take(pool.filter((l) => (l.category ?? '').trim() === 'Seguridad Pública'), 4)
    : []
  const enTecate = unfiltered
    ? take(pool.filter((l) => placeOf(l) === 'Tecate'), 4)
    : []
  const wide = unfiltered ? take(pool, 1)[0] : undefined
  const more = take(pool, 8)
  const wideSections = unfiltered
    ? WIDE.map((c) => ({
        title: c,
        href: `/noticias?categoria=${encodeURIComponent(c)}`,
        items: filtered.filter((l) => (l.category ?? '').trim() === c).slice(0, 4),
      }))
    : []

  const today = new Date().toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Tijuana',
  })

  const pill = (label: string, href: string, active: boolean) => (
    <Link
      key={label}
      href={href}
      aria-current={active ? 'true' : undefined}
      className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
        active
          ? 'border-gray-900 bg-gray-900 text-white'
          : 'border-gray-300 bg-white text-gray-700 hover:border-gray-900 hover:text-gray-900'
      }`}
    >
      {label}
    </Link>
  )
  const withParams = (next: { lugar?: string | null; categoria?: string | null }) => {
    const p = new URLSearchParams()
    const l = next.lugar === undefined ? place : next.lugar
    const c = next.categoria === undefined ? category : next.categoria
    if (l) p.set('lugar', l)
    if (c) p.set('categoria', c)
    const qs = p.toString()
    return qs ? `/noticias?${qs}` : '/noticias'
  }

  return (
    <main className="container mx-auto max-w-6xl px-4 pb-14">
      {/* Title + section/place pills replace the filter sidebar */}
      <div className="flex flex-wrap items-baseline gap-x-3 pt-5">
        <h1 className="font-news text-3xl font-bold text-gray-900">Noticias</h1>
        <span className="text-xs capitalize text-gray-500">
          Tecate y la región · {today}
        </span>
      </div>
      <div
        className="mt-3 flex gap-2 overflow-x-auto pb-1"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {pill('Todas', '/noticias', unfiltered)}
        {PLACES.map((p) => pill(p, withParams({ lugar: p }), place === p))}
        {NEWS_CATEGORIES.map((c) =>
          pill(c === 'Anuncios Comunitarios' ? 'Anuncios' : c, withParams({ categoria: c }), category === c),
        )}
      </div>

      {!hero ? (
        <p className="py-16 text-center text-sm text-gray-500">
          No hay noticias en esta sección todavía.
        </p>
      ) : (
        <>
          {/* Highlighted top: hero + pair (Al Jazeera pattern) */}
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            <Link
              href={`/listings/${hero.id}`}
              className="group relative block overflow-hidden rounded-2xl lg:col-span-2"
            >
              <Photo
                item={hero}
                className="aspect-[4/3] lg:aspect-[16/10] lg:h-full"
                sizes="(max-width: 1024px) 100vw, 760px"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 pt-16 text-white sm:p-5">
                <p className="text-xs opacity-90">{metaLine(hero, true)}</p>
                <h2 className="font-news mt-1 text-2xl font-bold leading-tight group-hover:underline sm:text-[32px]">
                  {hero.title}
                </h2>
                {dek(hero) && (
                  <p className="mt-2 hidden max-w-2xl text-sm leading-relaxed opacity-90 sm:block">
                    {dek(hero)}
                  </p>
                )}
              </div>
            </Link>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              {pair.map((item) => (
                <NewsCard key={item.id} item={item} />
              ))}
            </div>
          </div>

          {/* Top stories text module (MSN pattern) */}
          {topStories.length > 0 && (
            <section className="mt-8 lg:max-w-2xl">
              <h3 className="text-lg font-bold text-gray-900">Top stories</h3>
              <div className="mt-3 rounded-xl border border-gray-200 px-4">
                {topStories.map((item) => (
                  <Link
                    key={item.id}
                    href={`/listings/${item.id}`}
                    className="group block border-b border-gray-100 py-3 last:border-b-0"
                  >
                    <p className="text-[11px] text-gray-500">{metaLine(item, true)}</p>
                    <p className="mt-0.5 text-[15px] font-semibold leading-snug text-gray-900 group-hover:underline">
                      {item.title}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <Section
            title="Seguridad Pública"
            href="/noticias?categoria=Seguridad%20P%C3%BAblica"
            items={seguridad}
          />
          <Section title="En Tecate" href="/noticias?lugar=Tecate" items={enTecate} />

          {/* Wide highlight between sections */}
          {wide && (
            <Link
              href={`/listings/${wide.id}`}
              className="group mt-8 block overflow-hidden rounded-xl border border-gray-200 bg-white hover:border-gray-300"
            >
              <Photo item={wide} className="aspect-[16/9] lg:aspect-[21/9]" sizes="100vw" />
              <div className="p-4">
                <p className="text-[11px] text-gray-500">{metaLine(wide, true)}</p>
                <h4 className="font-news mt-1 text-xl font-bold leading-snug group-hover:underline">
                  {wide.title}
                </h4>
                {dek(wide) && <p className="mt-1 text-sm text-gray-500">{dek(wide)}</p>}
                <p className="mt-2 text-[11px] text-gray-400">
                  <Views item={wide} />
                </p>
              </div>
            </Link>
          )}

          <Section title="Más noticias" items={more} />
          {wideSections.map((sec) => (
            <Section key={sec.title} title={sec.title} href={sec.href} items={sec.items} />
          ))}

          {filtered.length >= limit && (
            <div className="mt-10 text-center">
              <Link
                href={`${withParams({})}${withParams({}).includes('?') ? '&' : '?'}ver=${limit + 24}`}
                className="inline-block rounded-full border border-gray-900 px-6 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-900 hover:text-white"
              >
                Cargar más noticias
              </Link>
            </div>
          )}
        </>
      )}
    </main>
  )
}
