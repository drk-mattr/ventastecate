// POST /api/listings/[id]/view
//
// Record one article view (migration 062): news articles only
// (avisos are news listings too — same listing_type), one counted
// view per viewer per day, bots excluded.
//
// Fail-open by design: every failure path returns
// { counted: false } with 200 (429 only when the per-IP rate
// limit trips), so a counting failure can never break the
// article page — the beacon that calls this ignores the result.

import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { isBotUserAgent, viewerHash } from '@/lib/listings/article-views'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: listingId } = await params

  // Bots, crawlers and link previewers never count — they fetch
  // HTML but never read the article. The client beacon is the
  // first filter (bots don't run JS); this is the second.
  const userAgent = request.headers.get('user-agent') ?? ''
  if (isBotUserAgent(userAgent)) {
    return NextResponse.json({ counted: false })
  }

  // Cheap abuse guard: a hammering client can't inflate anything
  // (the per-viewer-per-day rule bounds it anyway), it just
  // burns the endpoint. The consequence of tripping it is one
  // uncounted view — fail-open.
  const ip = clientIp(request.headers)
  const limit = rateLimit(`article-view:${ip}`, 30, 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json({ counted: false }, { status: 429 })
  }

  const admin = createAdminClient()
  if (!admin) {
    return NextResponse.json({ counted: false })
  }

  // Only news articles count. Products, events, services and
  // mentions all answer counted: false and store nothing.
  const { data: listing } = await admin
    .from('listings')
    .select('listing_type')
    .eq('id', listingId)
    .maybeSingle()
  if (!listing || listing.listing_type !== 'news') {
    return NextResponse.json({ counted: false })
  }

  // One counted view per viewer per day (UTC date). The
  // record_listing_view function inserts the dedupe row and only
  // bumps listings.views_count when the row is new.
  const viewedDate = new Date().toISOString().slice(0, 10)
  const { data, error } = await admin.rpc('record_listing_view', {
    p_listing_id: listingId,
    p_viewer_hash: await viewerHash(ip, userAgent),
    p_viewed_date: viewedDate,
  })
  if (error) {
    // Missing schema (migration 062 not applied yet) or any other
    // DB failure: fail open — the article page never depends on
    // this call.
    return NextResponse.json({ counted: false })
  }
  return NextResponse.json({ counted: data === true })
}
