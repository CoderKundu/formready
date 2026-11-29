import { describe, expect, it } from 'vitest'
import { checkChosenFiles, MAX_IMAGE_BYTES, MAX_PDF_FILES, MAX_PDF_TOTAL_BYTES } from './limits'

const sized = (...sizes: number[]) => sizes.map((size) => ({ size }))

describe('checkChosenFiles', () => {
  it('accepts a normal phone photo and a few scans', () => {
    expect(checkChosenFiles(sized(6_000_000), 'image')).toBeUndefined()
    expect(checkChosenFiles(sized(3_000_000, 4_000_000), 'pdf')).toBeUndefined()
  })

  it('refuses a photo over the limit with a plain reason', () => {
    expect(checkChosenFiles(sized(MAX_IMAGE_BYTES + 1), 'image')).toMatch(/^This photo is 31 MB, more than the 30 MB/)
  })

  it('counts PDFs together', () => {
    const half = MAX_PDF_TOTAL_BYTES / 2
    expect(checkChosenFiles(sized(half, half), 'pdf')).toBeUndefined()
    expect(checkChosenFiles(sized(half, half, 1024 * 1024), 'pdf')).toMatch(/^These PDFs add up to 101 MB/)
    expect(checkChosenFiles(sized(...new Array(MAX_PDF_FILES + 1).fill(1000)), 'pdf')).toMatch(/up to 30 at a time/)
  })
})
