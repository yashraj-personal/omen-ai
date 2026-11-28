import type { GatewayMessage, ProviderId } from '../types'

export interface ProviderRunInput {
  system: string
  messages: GatewayMessage[]
  model: string
  temperature: number
  signal?: AbortSignal
}

export interface ProviderAdapter {
  id: ProviderId
  label: string
  configured: boolean
  defaultModel: string
  supportsImages: boolean
  /**
   * Must throw a ProviderError for request-level failures BEFORE returning,
   * so the orchestrator can fall back without having streamed any text.
   */
  run(input: ProviderRunInput): Promise<AsyncIterable<string>>
}
