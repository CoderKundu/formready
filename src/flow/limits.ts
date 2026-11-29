// Largest files FormReady accepts, so a cheap phone is not asked to do
// more than its memory allows. Real inputs are far smaller: a phone photo
// is 2 to 12 MB and a scanned marksheet a few MB.

export const MAX_IMAGE_BYTES = 30 * 1024 * 1024
export const MAX_PDF_TOTAL_BYTES = 100 * 1024 * 1024
export const MAX_PDF_FILES = 30

// Rounded up, so a file just over a limit never reads as equal to it.
const megabytes = (bytes: number) => Math.ceil(bytes / (1024 * 1024))

// A plain-language reason the files cannot be used, or undefined if they can.
export function checkChosenFiles(files: readonly { size: number }[], kind: 'image' | 'pdf'): string | undefined {
  if (kind === 'image') {
    const file = files[0]
    if (file && file.size > MAX_IMAGE_BYTES) {
      return `This photo is ${megabytes(file.size)} MB, more than the ${megabytes(MAX_IMAGE_BYTES)} MB FormReady can handle. Use a normal photo from your camera, not a panorama or an edited export.`
    }
    return undefined
  }

  if (files.length > MAX_PDF_FILES) {
    return `That is ${files.length} files; FormReady can merge up to ${MAX_PDF_FILES} at a time. Merge them in two parts.`
  }
  const total = files.reduce((sum, file) => sum + file.size, 0)
  if (total > MAX_PDF_TOTAL_BYTES) {
    return `${files.length === 1 ? 'This PDF is' : 'These PDFs add up to'} ${megabytes(total)} MB, more than the ${megabytes(MAX_PDF_TOTAL_BYTES)} MB FormReady can handle. Choose fewer files, or scan at a lower resolution; 200 dpi is enough.`
  }
  return undefined
}
