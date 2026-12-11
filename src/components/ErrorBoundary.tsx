// Keeps one failing section from blanking the whole page. The rest of the page stays visible.
import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** What to show in place of the section that failed. */
  label?: string
}

interface State {
  failed: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    // Logged for the developer. The visitor sees a plain notice, not a blank page.
    console.error('Section failed to render:', error)
  }

  render() {
    if (this.state.failed) {
      return (
        <section className="rule px-[max(4vw,16px)] py-12">
          <p className="text-sm text-soft">{this.props.label ?? 'This part of the page could not be shown.'}</p>
        </section>
      )
    }
    return this.props.children
  }
}
