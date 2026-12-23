import { Component, type ReactNode } from "react";
import { Button } from "./ui";

type Props = { children: ReactNode; label?: string; resetKey?: string };
type State = { error: Error | null };

/** Keeps the nav shell alive when a page or map throws. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="rounded-2xl border border-line/80 bg-card/90 p-6 text-sm">
        <div className="font-display text-xl font-semibold text-navy">
          {this.props.label || "This view hit a problem"}
        </div>
        <p className="mt-2 max-w-lg text-muted">
          {this.state.error.message || "Something failed while rendering."} Use the navigation panel
          to open another page — the rest of the platform should still work.
        </p>
        <Button
          variant="secondary"
          className="mt-4"
          onClick={() => this.setState({ error: null })}
        >
          Try again
        </Button>
      </div>
    );
  }
}
