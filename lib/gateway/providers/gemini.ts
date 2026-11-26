import { classifyHttpError, ProviderError, toProviderError } from '../errors'
import { readSseData } from '../sse'
import type { GatewayMessage } from '../types'
import type { ProviderAdapter, ProviderRunInput } from './types'

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'

/**
 * Only models that Google offers on the Gemini API free tier. Requests for any
 * other model are rejected so a misconfiguration can never reach a paid model.
 * Override with the GEMINI_ALLOWED_MODELS env var (comma-separated).
 */
export const DEFAULT_GEMINI_FREE_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite']

function toGeminiContents(messages: GatewayMessage[]) {
  return messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [
        ...(m.images ?? []).map((img) => ({ inline_data: { mime_type: img.mimeType, data: img.data } })),
        { text: m.content || ' ' },
      ],
    }))
}

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
  error?: { message?: string; status?: string; code?: number }
}

function extractText(chunk: GeminiChunk) {
  return chunk.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
}

export function geminiAdapter(apiKey: string | undefined, defaultModel: string, allowedModels: string[]): ProviderAdapter {
  return {
    id: 'gemini',
    label: 'Google Gemini (free tier)',
    configured: Boolean(apiKey),
    defaultModel,
    supportsImages: true,
    async run({ system, messages, model, temperature, signal }: ProviderRunInput) {
      if (!allowedModels.includes(model)) {
        throw new ProviderError('invalid_model', `"${model}" is not on the free-tier allowlist. Allowed: ${allowedModels.join(', ')}.`, 400)
      }
      let response: Response
      try {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey ?? '' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system }] },
              contents: toGeminiContents(messages),
              generationConfig: { temperature, maxOutputTokens: 2048 },
            }),
            signal,
          },
        )
      } catch (error) {
        throw toProviderError('Gemini', error)
      }
      if (!response.ok || !response.body) {
        const body = await response.text().catch(() => '')
        throw classifyHttpError('Gemini', response.status, body, response.headers.get('retry-after'))
      }

      const body = response.body
      return (async function* () {
        for await (const data of readSseData(body)) {
          let chunk: GeminiChunk
          try {
            chunk = JSON.parse(data)
          } catch {
            continue
          }
          if (chunk.error) throw classifyHttpError('Gemini', chunk.error.code ?? 500, JSON.stringify(chunk.error))
          if (chunk.promptFeedback?.blockReason) {
            throw new ProviderError('safety', 'Gemini declined this message for safety reasons.', 400)
          }
          const text = extractText(chunk)
          if (text) yield text
          if (chunk.candidates?.[0]?.finishReason === 'SAFETY') {
            throw new ProviderError('safety', 'Gemini stopped this answer for safety reasons.', 400)
          }
        }
      })()
    },
  }
}
