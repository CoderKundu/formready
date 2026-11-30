import { describe, expect, it } from 'vitest'
import { isRoutineLog } from './mediapipe'

describe('isRoutineLog', () => {
  it('recognises the start-up lines MediaPipe prints every time', () => {
    for (const line of [
      'INFO: Created TensorFlow Lite XNNPACK delegate for CPU.',
      'Graph successfully started running.',
      'W1129 14:48:45.638000 2210688 gl_context.cc:1136] OpenGL error checking is disabled',
    ]) {
      expect(isRoutineLog(line)).toBe(true)
    }
  })

  it('lets real problems through', () => {
    expect(isRoutineLog('E1129 14:48:45.6 1 graph.cc:99] Failed to allocate tensors')).toBe(false)
    expect(isRoutineLog('Aborted(OOM)')).toBe(false)
  })
})
