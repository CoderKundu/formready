import type { Upload } from '../presets'
import type { ImageSettings, Prepared } from './prepare'

// What the flow remembers about each upload while moving between steps.
export interface UploadState {
  files: File[]
  settings: ImageSettings
  busy: boolean
  prepared?: Prepared
  // blob: address of the prepared file, for the preview and the download.
  // Made when the file is prepared and freed when it is replaced.
  fileUrl?: string
  // blob: address of the photo as chosen, for the before/after view.
  originalUrl?: string
  error?: string
  // A link to report the error, for failures that are a bug or a crash.
  errorReportUrl?: string
}

export const initialUploadState = (upload: Upload): UploadState => ({
  files: [],
  // Most exams want a plain white or light background.
  settings: { whiteBackground: upload.kind === 'photo' },
  busy: false,
})
