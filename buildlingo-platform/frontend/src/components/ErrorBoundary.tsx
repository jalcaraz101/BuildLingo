import { Component, type ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="panel" role="alert" style={{ margin: "2rem" }}>
        <h1>Something went wrong</h1>
        <p>Your saved progress is not affected.</p>
        <button type="button" className="primary" onClick={() => window.location.assign("/")}>Reload BuildLingo</button>
      </main>
    );
  }
}
