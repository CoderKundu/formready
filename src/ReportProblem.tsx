import { useState } from 'react'
import { REPORT_URL } from './report'

// A problem's details, shown in full before anyone shares them, with a copy
// button and a link to an empty bug form.
export default function ReportProblem({ details }: { details: string }) {
  const [copied, setCopied] = useState<'yes' | 'failed'>()

  async function copy() {
    try {
      await navigator.clipboard.writeText(details)
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <details className="report-problem">
      <summary>Report this problem</summary>
      <p>
        FormReady does not send these details anywhere. Read them, remove anything private such as a file
        name, and paste them into the public report if you want to.
      </p>
      <pre>{details}</pre>
      <div className="crash-actions">
        <button type="button" className="button button-quiet" onClick={() => void copy()}>
          Copy details
        </button>
        <a href={REPORT_URL} target="_blank" rel="noreferrer">
          Open a report on GitHub
        </a>
      </div>
      <p role="status">
        {copied === 'yes' && 'Copied.'}
        {copied === 'failed' && 'Could not copy. Select the text above instead.'}
      </p>
    </details>
  )
}
