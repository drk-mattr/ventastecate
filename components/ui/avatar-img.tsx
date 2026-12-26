'use client'

import { useState } from 'react'
import Image from 'next/image'

/**
 * Avatar image with an initials fallback (2026-12-26): profile
 * photos imported from Facebook are stored as Facebook CDN URLs,
 * which expire — and with the Facebook app restricted they cannot
 * be refreshed. A dead URL used to render the browser's broken-
 * image placeholder in the side panel, bottom bar, and header.
 * Now a failed load swaps to initials, same as having no photo.
 * Renders inside the caller's relative, rounded, overflow-hidden
 * circle; `initials` is what shows on error.
 */
export function AvatarImg({
  src,
  alt,
  initials,
}: {
  src: string
  alt: string
  initials: string
}) {
  const [failed, setFailed] = useState(false)
  if (failed) return <>{initials}</>
  return (
    <Image
      src={src}
      alt={alt}
      fill
      className="object-cover"
      onError={() => setFailed(true)}
    />
  )
}

export function initialsOf(name: string | null | undefined): string {
  if (!name) return 'U'
  return (
    name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'U'
  )
}
