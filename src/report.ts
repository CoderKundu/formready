// Problem reports. The link opens an empty GitHub bug form and carries no
// details, because anything in a link's address is sent the moment it is
// opened, before the person has chosen to submit. The details are shown on
// the page instead, to read, copy and paste if they want to.

export const REPORT_URL = 'https://github.com/CoderKundu/formready/issues/new?template=bug-report.yml'

const MAX_TECHNICAL = 1500

export interface ProblemDetails {
  // What went wrong, e.g. the error's message.
  summary: string
  // Which part of the app.
  where: string
  // Technical lines that help find the cause, such as a stack trace.
  technical?: string
}

export function problemDetails({ summary, where, technical }: ProblemDetails): string {
  return [
    `FormReady showed: ${summary}`,
    `Where: ${where}`,
    `Version: ${__APP_VERSION__}`,
    ...(technical ? [`Technical details:\n${technical.slice(0, MAX_TECHNICAL)}`] : []),
  ].join('\n')
}
