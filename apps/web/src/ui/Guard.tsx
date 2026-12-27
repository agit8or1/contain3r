/** Keeps an error in one part of the page from blanking all of it: React removes everything above an error nobody catches. */
import { Component, type ReactNode } from 'react';
import { noteProblem } from '../problems';

export class Guard extends Component<{ name: string; children: ReactNode; again?: unknown }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error) {
    noteProblem(`${this.props.name} failed to draw: ${error.stack ?? error.message}`);
  }
  /** another tab or view: try again */
  override componentDidUpdate(prev: { again?: unknown }) {
    if (this.state.error && prev.again !== this.props.again) this.setState({ error: null });
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="note bad guard" role="alert">
        <b>{this.props.name} could not be drawn.</b> Your design is safe. {this.state.error.message}
        <div>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
