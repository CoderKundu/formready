import { Component, type ErrorInfo, type ReactNode } from 'react'
import { problemReportUrl } from './report'

// Catches a crash in one part of the page, so the rest keeps working and
// the person sees what to do instead of a blank screen.

interface Props {
  // What this part is called in the message, e.g. "the exam steps".
  area: string
  children: ReactNode
}

interface State {
  error?: Error
  componentStack?: string
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = {}

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(_error: unknown, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack ?? undefined })
  }

  render() {
    const { error, componentStack } = this.state
    if (!error) return this.props.children

    const technical = [error.stack, componentStack].filter(Boolean).join('\n')
    return (
      <div className="crash" role="alert">
        <p className="crash-title">Something went wrong in {this.props.area}.</p>
        <p>
          Your files never left this device. Reload the page to start this part again; files you have
          prepared but not downloaded will be cleared.
        </p>
        <div className="crash-actions">
          <button type="button" className="button" onClick={() => window.location.reload()}>
            Reload the page
          </button>
          <a
            className="link-button"
            href={problemReportUrl({ summary: error.message || 'Unknown error', where: this.props.area, technical })}
            target="_blank"
            rel="noreferrer"
          >
            Report this problem
          </a>
        </div>
        <p className="crash-note">
          The report opens on GitHub with the error filled in. Nothing is sent until you submit it there, so
          check it first.
        </p>
      </div>
    )
  }
}
