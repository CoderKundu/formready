// Builds a link that opens a GitHub bug report with the technical details
// filled in. Nothing is sent by FormReady: the person sees the report on
// GitHub and decides whether to submit it. Files are never included.

const NEW_ISSUE = 'https://github.com/CoderKundu/formready/issues/new'
// Browsers and GitHub handle URLs up to about 8,000 characters.
const MAX_DETAILS = 1500

export interface ProblemDetails {
  // What went wrong, e.g. the error's message.
  summary: string
  // Where: the part of the app, and the exam and upload if known.
  where?: string
  // Technical lines that help find the cause, such as a stack trace.
  technical?: string
}

export function problemReportUrl(details: ProblemDetails): string {
  const what = [
    'What I was doing:',
    '',
    '',
    `FormReady showed: ${details.summary}`,
    details.technical ? `\nTechnical details:\n${details.technical.slice(0, MAX_DETAILS)}` : '',
    `\nVersion: ${__APP_VERSION__}`,
  ].join('\n')

  const params = new URLSearchParams({
    template: 'bug-report.yml',
    title: `Problem: ${details.summary.slice(0, 80)}`,
    what,
    device: typeof navigator === 'undefined' ? '' : navigator.userAgent,
  })
  if (details.where) params.set('exam', details.where)
  return `${NEW_ISSUE}?${params}`
}
