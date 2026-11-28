'use client'

/**
 * Analyzed images live only in memory for the current tab: previews are object
 * URLs and the File is kept so a failed analysis can be retried. Nothing is
 * written to IndexedDB, the Cache API or any server.
 */
const images = new Map<string, { file: File; url: string }>()
const MAX_IMAGES = 12

export function rememberImage(messageId: string, file: File) {
  const url = URL.createObjectURL(file)
  images.set(messageId, { file, url })
  while (images.size > MAX_IMAGES) {
    const [oldest, entry] = images.entries().next().value as [string, { url: string }]
    URL.revokeObjectURL(entry.url)
    images.delete(oldest)
  }
  return url
}

export const imagePreview = (messageId: string) => images.get(messageId)?.url
export const imageFile = (messageId: string) => images.get(messageId)?.file
