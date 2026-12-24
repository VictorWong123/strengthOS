import { useEffect, useRef, useState, type ReactNode } from 'react'
import { directMediaUrl, loadProxyImage, type MediaFailure } from '../lib/exerciseMedia'
import { supabase } from '../lib/supabase'

type ExerciseMediaProps = {
  src: string | string[] | null
  alt: string
  fallback: ReactNode
  className: string
  videoClassName?: string
  controls?: boolean
  loading?: 'eager' | 'lazy'
  decoding?: 'async' | 'auto' | 'sync'
}

async function sessionToken() {
  const { data, error } = await supabase.auth.getSession()
  return error ? undefined : data.session?.access_token
}

export function ExerciseMedia({ src, ...props }: ExerciseMediaProps) {
  const sources = [...new Set((Array.isArray(src) ? src : [src]).filter((url): url is string => Boolean(url)))]
  if (!sources.length) return props.fallback
  return <MediaSources key={JSON.stringify(sources)} {...props} sources={sources} />
}

function MediaSources({
  sources,
  alt,
  className,
  videoClassName = className,
  controls = false,
  loading = 'lazy',
  decoding,
}: Omit<ExerciseMediaProps, 'src'> & { sources: string[] }) {
  const placeholder = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(loading === 'eager')
  const [index, setIndex] = useState(0)
  const [image, setImage] = useState<string | null>(null)
  const [failure, setFailure] = useState<MediaFailure>('unavailable')
  const source = sources[index]
  const direct = source && directMediaUrl(source)

  useEffect(() => {
    const element = placeholder.current
    if (visible || !element) return
    if (!('IntersectionObserver' in window)) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setVisible(true)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [visible])

  function advance(reason: MediaFailure) {
    setFailure(reason)
    setImage(null)
    setIndex((i) => i + 1)
  }

  useEffect(() => {
    if (!visible || !source || direct) return
    const controller = new AbortController()
    let objectUrl: string | undefined
    loadProxyImage(source, import.meta.env.VITE_API_URL, sessionToken, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        if (typeof result === 'string') return advance(result)
        objectUrl = URL.createObjectURL(result)
        setImage(objectUrl)
      })
      .catch(() => {
        if (!controller.signal.aborted) advance('unavailable')
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [direct, source, visible])

  if (!source) {
    if (!controls) return <span>{failure === 'limited' ? 'Limit reached' : 'Unavailable'}</span>
    const messages = {
      limited: 'Image request limit reached. Try again later.',
      missing: 'No demonstration found for this exercise.',
      unavailable: 'The demonstration could not load.',
    }
    return <div className="p-4 text-center text-sm text-text-muted" role="status">{messages[failure]}</div>
  }

  const url = direct || image
  if (!visible || !url) {
    return <span ref={placeholder} className="block min-h-8 w-full" aria-busy="true" />
  }
  return direct && /\.(mp4|webm|mov)(\?|#|$)/i.test(direct) ? (
    <video
      src={direct}
      controls={controls}
      preload="metadata"
      onError={() => advance('unavailable')}
      className={videoClassName}
      aria-label={alt}
    />
  ) : (
    <img
      src={url}
      alt={alt}
      loading={loading}
      decoding={decoding}
      referrerPolicy="no-referrer"
      onError={() => advance('unavailable')}
      className={className}
    />
  )
}
