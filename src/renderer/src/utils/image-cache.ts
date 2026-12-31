const MAX_LOADED_CACHE = 2000
const loadedUrls = new Set<string>()

export function isImageUrlLoaded(url: string): boolean {
  return Boolean(url) && loadedUrls.has(url)
}

export function markImageUrlLoaded(url: string): void {
  if (!url || loadedUrls.has(url)) return
  loadedUrls.add(url)
  if (loadedUrls.size > MAX_LOADED_CACHE) {
    const oldest = loadedUrls.values().next().value
    if (oldest !== undefined) loadedUrls.delete(oldest)
  }
}

export function clearLoadedImageCache(): void {
  loadedUrls.clear()
}
