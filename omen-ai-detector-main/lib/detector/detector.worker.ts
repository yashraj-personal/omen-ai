/// <reference lib="webworker" />
import { createEngine } from './engine-core'
import { DetectorError, type DetectorBackend } from './types'

export type WorkerRequest =
  | { type: 'init'; id: number; backend?: DetectorBackend }
  | { type: 'analyze'; id: number; file: Blob; name: string; backend?: DetectorBackend }

const scope = self as unknown as DedicatedWorkerGlobalScope
let engine: ReturnType<typeof createEngine> | null = null

const getEngine = (backend?: DetectorBackend) =>
  (engine ??= createEngine({ backend, onStatus: (status) => scope.postMessage({ type: 'status', status }) }))

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'init') {
      await getEngine(msg.backend).init()
      scope.postMessage({ type: 'done', id: msg.id })
    } else {
      const result = await getEngine(msg.backend).analyze(msg.file, msg.name)
      scope.postMessage({ type: 'done', id: msg.id, result })
    }
  } catch (error) {
    scope.postMessage({
      type: 'error',
      id: msg.id,
      code: error instanceof DetectorError ? error.code : 'inference',
      message: error instanceof Error ? error.message : 'Unknown detector error.',
    })
  }
}
