'use client'

import { useEffect, useRef } from 'react'

/**
 * Article view beacon (migration 062): counts one view per viewer
 * per day for a news article, via POST /api/listings/[id]/view.
 *
 * A client beacon — not a count inside the server render — on
 * purpose: Next.js <Link> prefetch executes the server render
 * for articles a reader never opens, and bots fetch the HTML
 * without running JS, so a beacon counts real reads only.
 * Fire-and-forget: a failed beacon is swallowed and can never
 * affect the page. Mounted by NewsArticle only.
 */
export function ArticleViewTracker({ listingId }: { listingId: string }) {
  const fired = useRef(false)

  useEffect(() => {
    if (fired.current) return
    fired.current = true
    fetch(`/api/listings/${listingId}/view`, {
      method: 'POST',
      keepalive: true,
    }).catch(() => {
      // Counting must never break the article.
    })
  }, [listingId])

  return null
}
