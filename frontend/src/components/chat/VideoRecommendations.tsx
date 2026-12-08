import { useEffect, useMemo, useState } from 'react'
import { ArrowSquareOut, Play } from '@phosphor-icons/react'
import type { SourceItem } from '../../types'

function sourceMetadata(item: SourceItem) {
  return item.payload?.metadata ?? item.metadata
}

interface VideoPreview {
  url: string
  title: string
}

export function VideoRecommendations({ sources }: { sources: SourceItem[] }) {
  const videoUrls = useMemo(
    () =>
      Array.from(
        new Set(
          sources
            .map(source => sourceMetadata(source)?.source?.url)
            .filter((url): url is string => Boolean(url)),
        ),
      ),
    [sources],
  )
  const [videos, setVideos] = useState<VideoPreview[]>([])

  useEffect(() => {
    let cancelled = false

    const initialVideos: VideoPreview[] = videoUrls.slice(0, 2).map(url => ({
      url,
      title: 'Related video',
    }))
    setVideos(initialVideos)

    Promise.all(
      videoUrls.slice(0, 2).map(async url => {
        if (!url.includes('tiktok.com/')) {
          return { url, title: 'Related video' } satisfies VideoPreview
        }
        try {
          const response = await fetch(
            `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`,
          )
          if (!response.ok) return { url, title: 'Watch on TikTok' }
          const data = await response.json()
          return {
            url,
            title: data.title?.trim() || 'Watch on TikTok',
          } satisfies VideoPreview
        } catch {
          return { url, title: 'Watch on TikTok' } satisfies VideoPreview
        }
      }),
    ).then(results => {
      if (!cancelled) setVideos(results)
    })

    return () => {
      cancelled = true
    }
  }, [videoUrls])

  if (videos.length === 0) return null

  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-faint">
        Watch Fahad talk about this
      </p>
      <ul className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
        {videos.map(video => (
          <li key={video.url} className="min-w-0">
            <a
              href={video.url}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex max-w-full items-center gap-2.5 rounded-lg border border-line bg-surface py-1.5 pl-1.5 pr-3 text-[13.5px] text-ink transition-colors hover:border-accent hover:text-accent"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-accent text-accent-ink">
                <Play size={12} weight="fill" />
              </span>
              <span className="truncate sm:max-w-[280px]">{video.title}</span>
              <ArrowSquareOut size={13} className="shrink-0 text-faint group-hover:text-accent" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
