/**
 * Supplementary provenance checks over raw image bytes. Ported from Detectra's
 * extension/src/lib/meta.js (MIT). Metadata can name a generator, but its
 * absence proves nothing and EXIF is editable — so these signals are shown
 * alongside the neural score and never change it.
 */
import type { MetadataSignal } from './types'

const AI_GENERATOR_MARKERS = [
  'midjourney', 'dall-e', 'dall·e', 'dalle', 'openai', 'gpt-4o', 'chatgpt',
  'adobe firefly', 'firefly', 'stable diffusion', 'stablediffusion', 'sdxl',
  'stability ai', 'stability.ai', 'flux', 'black forest labs', 'ideogram',
  'recraft', 'imagen', 'gemini', 'grok', 'aurora', 'novelai', 'comfyui',
  'invokeai', 'automatic1111', 'sd-webui', 'fooocus', 'draw things',
  'leonardo.ai', 'leonardo ai', 'krea', 'luma', 'reve', 'seedream', 'kling',
  'wan2', 'hidream', 'playground ai', 'bing image creator', 'designer.microsoft',
]

const IPTC_AI_SOURCETYPES = ['trainedalgorithmicmedia', 'compositewithtrainedalgorithmicmedia', 'algorithmicmedia']

const latin1 = new TextDecoder('latin1')

const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0
const ascii = (b: Uint8Array, o: number, n: number) => latin1.decode(b.subarray(o, o + n))
const sig = (id: string, kind: MetadataSignal['kind'], label: string, detail: string): MetadataSignal => ({ id, kind, label, detail })
const trim = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s)

function scanPNG(u8: Uint8Array, out: MetadataSignal[]) {
  let o = 8
  while (o + 12 <= u8.length) {
    const len = u32(u8, o)
    const type = ascii(u8, o + 4, 4)
    const dataStart = o + 8
    if (len > u8.length - dataStart) break
    if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
      const raw = u8.subarray(dataStart, dataStart + Math.min(len, 1 << 20))
      const nul = raw.indexOf(0)
      const key = nul > 0 ? latin1.decode(raw.subarray(0, nul)).toLowerCase() : ''
      const text = latin1.decode(raw.subarray(nul + 1))
      if (key === 'parameters' && /steps:|sampler:|cfg scale:/i.test(text)) {
        out.push(sig('sd-parameters', 'ai', 'Stable Diffusion parameters embedded', `PNG "parameters" chunk (${trim(text, 80)})`))
      } else if ((key === 'prompt' || key === 'workflow') && /"class_type"|"inputs"/.test(text)) {
        out.push(sig('comfyui-workflow', 'ai', 'ComfyUI workflow embedded', `PNG "${key}" chunk contains a node graph`))
      } else if (key === 'software' && /novelai/i.test(text)) {
        out.push(sig('novelai', 'ai', 'NovelAI software tag', trim(text, 80)))
      } else if (key === 'xml:com.adobe.xmp') {
        scanXMPText(text, out)
      }
    } else if (type === 'caBX') {
      out.push(sig('c2pa-present', 'info', 'C2PA Content Credentials found', 'PNG caBX (JUMBF) chunk'))
      scanC2PABytes(u8.subarray(dataStart, dataStart + Math.min(len, 1 << 21)), out)
    } else if (type === 'eXIf') {
      scanTIFF(u8.subarray(dataStart, dataStart + len), out)
    }
    o = dataStart + len + 4
  }
}

function scanJPEG(u8: Uint8Array, out: MetadataSignal[]) {
  let o = 2
  while (o + 4 <= u8.length) {
    if (u8[o] !== 0xff) {
      o++
      continue
    }
    const marker = u8[o + 1]
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      o += 2
      continue
    }
    if (marker === 0xda) break
    const len = (u8[o + 2] << 8) | u8[o + 3]
    const seg = u8.subarray(o + 4, o + 2 + len)
    if (marker === 0xe1) {
      const head = ascii(seg, 0, Math.min(32, seg.length))
      if (head.startsWith('Exif\x00\x00')) scanTIFF(seg.subarray(6), out)
      else if (head.includes('ns.adobe.com/xap')) scanXMPText(latin1.decode(seg), out)
    } else if (marker === 0xeb) {
      const s = latin1.decode(seg.subarray(0, Math.min(seg.length, 64)))
      if (s.includes('JP') || s.includes('jumb') || s.includes('c2pa')) {
        out.push(sig('c2pa-present', 'info', 'C2PA Content Credentials found', 'JPEG APP11 JUMBF box'))
        scanC2PABytes(seg, out)
      }
    } else if (marker === 0xed) {
      const s = latin1.decode(seg).toLowerCase()
      const t = IPTC_AI_SOURCETYPES.find((x) => s.includes(x))
      if (t) out.push(sig('iptc-ai', 'ai', 'IPTC digitalSourceType marks generative AI', t))
    }
    o += 2 + len
  }
}

interface IfdEntry {
  count: number
  valueOffset: number
}

function scanTIFF(t: Uint8Array, out: MetadataSignal[]) {
  if (t.length < 14) return
  const le = ascii(t, 0, 2) === 'II'
  const rd16 = (o: number) => (le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1])
  const rd32 = (o: number) =>
    (le ? t[o] | (t[o + 1] << 8) | (t[o + 2] << 16) | (t[o + 3] << 24) : (t[o] << 24) | (t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]) >>> 0
  const readIFD = (off: number, tags: Record<number, (v: IfdEntry) => void>) => {
    if (off + 2 > t.length) return
    const n = rd16(off)
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12
      if (e + 12 > t.length) return
      const tag = rd16(e)
      const type = rd16(e + 2)
      const count = rd32(e + 4)
      const size = (type === 3 ? 2 : type === 4 ? 4 : 1) * count
      const valueOffset = size > 4 ? rd32(e + 8) : e + 8
      tags[tag]?.({ count, valueOffset })
    }
  }
  const str = (v: IfdEntry) =>
    v.valueOffset + v.count > t.length ? '' : latin1.decode(t.subarray(v.valueOffset, v.valueOffset + v.count)).replace(/\0+$/, '').trim()

  const found = { software: '', make: '', model: '', hasMakerNote: false, hasDateTimeOriginal: false }
  let exifOff = 0
  readIFD(rd32(4), {
    0x0131: (v) => (found.software = str(v)),
    0x010f: (v) => (found.make = str(v)),
    0x0110: (v) => (found.model = str(v)),
    0x8769: (v) => (exifOff = v.valueOffset),
  })
  if (exifOff) {
    readIFD(exifOff, {
      0x927c: () => (found.hasMakerNote = true),
      0x9003: () => (found.hasDateTimeOriginal = true),
    })
  }
  const sw = found.software.toLowerCase()
  const hit = AI_GENERATOR_MARKERS.find((m) => sw.includes(m))
  if (hit) out.push(sig('exif-ai-software', 'ai', `EXIF Software: ${found.software}`, `matches AI generator "${hit}"`))
  if ((found.make || found.model) && !hit) {
    const camera = [found.make, found.model].filter(Boolean).join(' ')
    out.push(
      sig(
        'camera-exif',
        found.hasMakerNote ? 'real' : 'info',
        `Camera EXIF: ${camera}`,
        `${found.hasMakerNote ? 'MakerNote present' : 'no MakerNote'}${found.hasDateTimeOriginal ? ', capture time present' : ''} — editable, context only`,
      ),
    )
  } else if (found.software && !hit) {
    out.push(sig('exif-software', 'info', `EXIF Software: ${trim(found.software, 60)}`, 'editing or export software'))
  }
}

function scanXMPText(s: string, out: MetadataSignal[]) {
  const l = s.toLowerCase()
  const t = IPTC_AI_SOURCETYPES.find((x) => l.includes('digitalsourcetype') && l.includes(x))
  if (t) out.push(sig('iptc-ai', 'ai', 'XMP digitalSourceType marks generative AI', t))
  const creator = l.match(/creatortool[^<>"]{0,10}[>"']([^<"']{1,80})/)
  const hay = creator ? creator[1] : l
  const hit = AI_GENERATOR_MARKERS.find((m) => hay.includes(m))
  if (hit) out.push(sig('xmp-ai', 'ai', 'XMP metadata names an AI generator', `"${hit}"`))
  if (l.includes('midjourney') || /job id:\s*[0-9a-f-]{36}/.test(l)) {
    out.push(sig('xmp-midjourney', 'ai', 'Midjourney job metadata found', 'XMP description contains a prompt or Job ID'))
  }
}

function scanC2PABytes(seg: Uint8Array, out: MetadataSignal[]) {
  const s = latin1.decode(seg.subarray(0, Math.min(seg.length, 1 << 20))).toLowerCase()
  const hit = AI_GENERATOR_MARKERS.find((m) => s.includes(m))
  if (hit) out.push(sig('c2pa-ai', 'ai', 'C2PA manifest names an AI generator', `claim generator matches "${hit}"`))
  else if (/leica|nikon|sony|canon|truepic|capture/.test(s)) out.push(sig('c2pa-camera', 'real', 'C2PA manifest suggests camera capture', 'signature not verified — context only'))
}

function scanGenericStrings(u8: Uint8Array, out: MetadataSignal[]) {
  const cap = 1 << 20
  const head = latin1.decode(u8.subarray(0, Math.min(cap, u8.length))).toLowerCase()
  const tail = u8.length > cap ? latin1.decode(u8.subarray(u8.length - cap)).toLowerCase() : ''
  const hay = `${head}\n${tail}`
  if (!out.some((s) => s.id.startsWith('c2pa')) && (hay.includes('c2pa.claim') || hay.includes('c2pa_manifest'))) {
    out.push(sig('c2pa-present', 'info', 'C2PA Content Credentials found', 'unstructured scan'))
    const hit = AI_GENERATOR_MARKERS.find((m) => hay.includes(m))
    if (hit) out.push(sig('c2pa-ai', 'ai', 'C2PA manifest names an AI generator', `"${hit}"`))
  }
  if (!out.some((s) => s.id === 'iptc-ai')) {
    const t = IPTC_AI_SOURCETYPES.find((x) => hay.includes('digitalsourcetype') && hay.includes(x))
    if (t) out.push(sig('iptc-ai', 'ai', 'digitalSourceType marks generative AI', t))
  }
}

export function scanMetadata(u8: Uint8Array): MetadataSignal[] {
  const out: MetadataSignal[] = []
  try {
    if (u8.length > 8 && u8[0] === 0x89 && u8[1] === 0x50) scanPNG(u8, out)
    else if (u8.length > 4 && u8[0] === 0xff && u8[1] === 0xd8) scanJPEG(u8, out)
    scanGenericStrings(u8, out)
  } catch (error) {
    out.push(sig('meta-error', 'info', 'Metadata scan incomplete', error instanceof Error ? error.message : String(error)))
  }
  const seen = new Set<string>()
  return out.filter((s) => !seen.has(s.id) && (seen.add(s.id), true))
}

/** Identify the real container format from magic bytes (ignores the file extension). */
export function sniffImageType(u8: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (u8.length >= 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return 'image/jpeg'
  if (u8.length >= 8 && u8[0] === 0x89 && ascii(u8, 1, 3) === 'PNG') return 'image/png'
  if (u8.length >= 12 && ascii(u8, 0, 4) === 'RIFF' && ascii(u8, 8, 4) === 'WEBP') return 'image/webp'
  return null
}
