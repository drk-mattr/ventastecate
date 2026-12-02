import Image from 'next/image'
import Link from 'next/link'
import { User } from 'lucide-react'
import { AddStoryButton } from '@/components/stories/add-story-button'

// Facebook-style composer at the top of the main feed (2026-12-02):
// the posting entry point for a listing, replacing the small dashed
// "+" that used to sit in the feed tabs row. Avatar + a pill that
// opens the listing form, and a quiet Historia action (signed in
// only) so the story entry point survives — the rail is hidden while
// there are no stories, so without it stories would be un-addable
// at cold start. Monochrome: no orange anywhere in this component.
interface FeedComposerProps {
  avatarUrl: string | null
  signedIn: boolean
}

export function FeedComposer({ avatarUrl, signedIn }: FeedComposerProps) {
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-3 py-2.5">
      <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-100">
        {avatarUrl ? (
          <Image src={avatarUrl} alt="" fill className="object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-gray-500">
            <User className="h-5 w-5" />
          </span>
        )}
      </span>
      <Link
        href="/listings/new"
        className="min-w-0 flex-1 truncate rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-500 hover:bg-gray-200 hover:text-gray-900"
      >
        ¿Qué quieres publicar?
      </Link>
      {signedIn && <AddStoryButton variant="composer" />}
    </div>
  )
}
