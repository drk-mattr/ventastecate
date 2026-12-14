import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

function authorized(request: NextRequest): boolean {
  const expected = process.env.INTERNAL_POST_TOKEN
  if (!expected) return false
  const header = request.headers.get('authorization') || ''
  if (!header.startsWith('Bearer ')) return false
  const token = header.slice('Bearer '.length)
  if (token.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

// Moderator-only business shell fill. NOT a public route: it requires
// the INTERNAL_POST_TOKEN Worker secret, the same token as internal
// posting and business-bulk.
//
// Two modes:
// - { list_empty: { city?, category?, limit? } } — shells missing
//   phone, address, or hours, so the moderator can see what to fill.
// - { updates: [{ business_id, phone?, address?, hours?, website?,
//   category? }] } — FILL-EMPTY-ONLY: a field that already has a
//   value is skipped, never overwritten. Seeding from public info
//   must not clobber what a user or owner already contributed.
//   Every filled field is logged to business_contributions under
//   the @ventastecate community account, same attribution table the
//   public suggest-info flow uses.
const FIELDS = ['phone', 'address', 'hours', 'category', 'website'] as const
const MAX_LEN: Record<string, number> = {
  phone: 40,
  address: 200,
  hours: 200,
  category: 100,
  website: 200,
}

export async function POST(request: NextRequest) {
  try {
    if (!authorized(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const admin = createAdminClient()
    if (!admin) {
      return NextResponse.json({ error: 'Service key not configured' }, { status: 503 })
    }
    const body = await request.json()

    // ── List mode ──
    if (body.list_empty && typeof body.list_empty === 'object') {
      const city = typeof body.list_empty.city === 'string' ? body.list_empty.city.trim() : 'Tecate'
      const category = typeof body.list_empty.category === 'string' ? body.list_empty.category.trim() : ''
      const limit = Math.min(Math.max(Number(body.list_empty.limit) || 100, 1), 200)
      let query = admin
        .from('businesses')
        .select('id, name, category, city, location, phone, address, hours, website')
        .or('phone.is.null,phone.eq.,address.is.null,address.eq.,hours.is.null,hours.eq.')
        .order('name_normalized', { ascending: true })
        .limit(limit)
      if (city) query = query.eq('city', city)
      if (category) query = query.ilike('category', `%${category}%`)
      const { data, error } = await query
      if (error) {
        console.error('business-update list error:', error.message)
        return NextResponse.json({ error: 'No se pudo listar' }, { status: 500 })
      }
      return NextResponse.json({ businesses: data ?? [] })
    }

    // ── Fill mode ──
    const items = body.updates
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return NextResponse.json({ error: 'updates must be an array of 1-50 items' }, { status: 400 })
    }

    // Attribution: the @ventastecate community account.
    const { data: community } = await admin
      .from('profiles')
      .select('id')
      .eq('username', 'ventastecate')
      .maybeSingle()
    const contributorId = community?.id ?? null

    const results: {
      business_id: string
      name?: string
      filled: string[]
      skipped: string[]
      error?: string
    }[] = []

    for (const item of items) {
      const businessId = typeof item.business_id === 'string' ? item.business_id.trim() : ''
      if (!businessId) {
        results.push({ business_id: '', filled: [], skipped: [], error: 'business_id is required' })
        continue
      }
      const values: Record<string, string> = {}
      let invalid = ''
      for (const field of FIELDS) {
        const raw = item[field]
        if (typeof raw !== 'string') continue
        const trimmed = raw.trim()
        if (!trimmed) continue
        if (trimmed.length > MAX_LEN[field]) {
          invalid = `${field} too long`
          break
        }
        values[field] = trimmed
      }
      if (invalid) {
        results.push({ business_id: businessId, filled: [], skipped: [], error: invalid })
        continue
      }
      if (Object.keys(values).length === 0) {
        results.push({ business_id: businessId, filled: [], skipped: [], error: 'no fields given' })
        continue
      }

      const { data: business, error: bizError } = await admin
        .from('businesses')
        .select('id, name, phone, address, hours, category, website')
        .eq('id', businessId)
        .maybeSingle()
      if (bizError || !business) {
        results.push({ business_id: businessId, filled: [], skipped: [], error: 'business not found' })
        continue
      }

      const filled: string[] = []
      const skipped: string[] = []
      const updates: Record<string, string> = {}
      for (const [field, newValue] of Object.entries(values)) {
        const oldValue = (business as Record<string, unknown>)[field] as string | null
        if (oldValue && oldValue.trim()) {
          skipped.push(field)
          continue
        }
        updates[field] =
          field === 'website' && !/^https?:\/\//i.test(newValue) ? `https://${newValue}` : newValue
        filled.push(field)
      }

      if (filled.length > 0) {
        const { error: updateError } = await admin
          .from('businesses')
          .update(updates)
          .eq('id', businessId)
        if (updateError) {
          console.error('business-update fill error:', updateError.message)
          results.push({
            business_id: businessId,
            name: business.name,
            filled: [],
            skipped,
            error: 'update failed',
          })
          continue
        }
        if (contributorId) {
          const { error: logError } = await admin.from('business_contributions').insert(
            filled.map((field) => ({
              business_id: businessId,
              user_id: contributorId,
              field,
              old_value: null,
              new_value: updates[field],
            })),
          )
          if (logError) {
            // Values are live; a missing log must be loud, not fatal —
            // same rule as the public suggest-info flow.
            console.error('business-update contribution log error:', logError.message)
          }
        }
      }

      results.push({ business_id: businessId, name: business.name, filled, skipped })
    }

    return NextResponse.json({ results })
  } catch (err) {
    console.error('business-update error:', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
