import type { Attachment } from '@/types/chat'

export const MAX_FILE_BYTES = 8 * 1024 * 1024
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const MAX_ATTACHMENTS = 4
export const MAX_EXTRACTED_CHARS = 40_000
export const ACCEPT = '.pdf,.txt,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,image/jpeg,image/png,image/webp'

export class FileValidationError extends Error {}

function kindOf(file: File): Attachment['kind'] | null {
  const name = file.name.toLowerCase()
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (file.type === 'text/plain' || name.endsWith('.txt')) return 'text'
  if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return 'image'
  return null
}

function readAsBase64(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

async function extractPdfText(file: File) {
  const { extractText, getDocumentProxy } = await import('unpdf')
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
  const { text } = await extractText(pdf, { mergePages: true })
  return String(text).trim()
}

/** Processes the file entirely in the browser. Nothing is uploaded until the user sends. */
export async function processFile(file: File): Promise<Attachment> {
  const kind = kindOf(file)
  if (!kind) throw new FileValidationError(`"${file.name}" isn't supported. Use PDF, TXT, JPG, PNG or WEBP.`)
  if (file.size > MAX_FILE_BYTES) throw new FileValidationError(`"${file.name}" is larger than 8 MB.`)
  const base = { id: crypto.randomUUID(), name: file.name, size: file.size, kind }

  if (kind === 'image') {
    if (file.size > MAX_IMAGE_BYTES) throw new FileValidationError(`Images must be under 4 MB ("${file.name}").`)
    return {
      ...base,
      image: { mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp', data: await readAsBase64(file) },
      previewUrl: URL.createObjectURL(file),
    }
  }

  const text = kind === 'pdf' ? await extractPdfText(file) : await file.text()
  if (!text.trim()) {
    throw new FileValidationError(
      kind === 'pdf' ? `No selectable text found in "${file.name}". Scanned PDFs need OCR, which isn't supported yet.` : `"${file.name}" is empty.`,
    )
  }
  return { ...base, text: text.slice(0, MAX_EXTRACTED_CHARS) }
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Text that is appended to the user message when sent to the model. */
export function attachmentsToContext(attachments: Pick<Attachment, 'name' | 'kind' | 'text'>[]) {
  return attachments
    .filter((a) => a.text)
    .map((a) => `\n\n---\nAttached file: ${a.name}\n\`\`\`\n${a.text}\n\`\`\``)
    .join('')
}
