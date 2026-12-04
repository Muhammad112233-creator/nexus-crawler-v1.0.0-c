import type { SocialPlatform } from '@/extraction/types'

/** Hosts of the social platforms the app knows about. A host matches itself and any subdomain. */
const PLATFORM_HOSTS: Record<SocialPlatform, readonly string[]> = {
  facebook: ['facebook.com', 'fb.com', 'fb.me'],
  instagram: ['instagram.com'],
  linkedin: ['linkedin.com', 'lnkd.in'],
  x: ['x.com', 'twitter.com', 't.co'],
  youtube: ['youtube.com', 'youtu.be'],
  tiktok: ['tiktok.com'],
  pinterest: ['pinterest.com', 'pin.it'],
  reddit: ['reddit.com', 'redd.it'],
}

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  x: 'X (Twitter)',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  pinterest: 'Pinterest',
  reddit: 'Reddit',
}

export const SOCIAL_PLATFORMS = Object.keys(PLATFORM_HOSTS) as SocialPlatform[]

/** The social platform a URL belongs to, or null for any other site. Returns null for anything that is not a web URL. */
export function platformOfUrl(url: string): SocialPlatform | null {
  let host: string
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    host = parsed.hostname.toLowerCase()
  } catch {
    return null
  }
  for (const platform of SOCIAL_PLATFORMS) {
    if (PLATFORM_HOSTS[platform].some((domain) => host === domain || host.endsWith(`.${domain}`))) return platform
  }
  return null
}

/** Main domain used in a `site:` search for each platform. */
export const PLATFORM_SEARCH_SITE: Record<SocialPlatform, string> = {
  facebook: 'facebook.com',
  instagram: 'instagram.com',
  linkedin: 'linkedin.com/company',
  x: 'x.com',
  youtube: 'youtube.com',
  tiktok: 'tiktok.com',
  pinterest: 'pinterest.com',
  reddit: 'reddit.com',
}
