import { Component, Suspense } from "react";
import { Loading } from "./UI";

export default class PageErrorBoundary extends Component {
  state = { failed: false, notDownloaded: false };

  static getDerivedStateFromError(error) {
    return { failed: true, notDownloaded: Boolean(error?.pageNotDownloaded) };
  }

  componentDidCatch(error) {
    console.error("SOCConsult page render failed:", error);
  }

  // A page that could not be downloaded is asked for again only by a reload.
  retry = () => this.state.notDownloaded ? window.location.reload() : this.setState({ failed: false });

  render() {
    if (this.state.failed) {
      return (
        // Same card as the 404 page (pixel divider on top) with the red "!" tile from ErrorState.
        <section className="relative min-w-0 overflow-hidden rounded-[10px] border border-line bg-white px-4 py-12 text-center shadow-[0_1px_2px_rgba(26,7,9,0.04)] sm:px-8 sm:py-14">
          <span aria-hidden="true" className="pixel-divider absolute inset-x-0 top-0" />
          <span aria-hidden="true" className="mx-auto mb-5 grid h-11 w-11 place-items-center rounded-md border border-red-200 bg-red-50 font-display text-xl font-bold text-red-700">!</span>
          <h1 className="page-title">
            Unable to display this page.
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-stone-600 sm:text-[15px]">
            {this.state.notDownloaded ? "This page could not be downloaded. Check your connection and try again." : "A page error occurred. Reload the page or return to the dashboard."}
          </p>
          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              className="btn-primary"
              onClick={this.retry}
            >
              Try Again
            </button>
            {!this.state.notDownloaded && <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>
              Reload Page
            </button>}
            {this.props.dashboard && (
              // A plain link, so the dashboard starts fresh even if it is the page that failed.
              <a className="btn-secondary" href={this.props.dashboard}>
                Go to Dashboard
              </a>
            )}
          </div>
        </section>
      );
    }
    return <Suspense fallback={<Loading message="Loading page…" />}>{this.props.children}</Suspense>;
  }
}
