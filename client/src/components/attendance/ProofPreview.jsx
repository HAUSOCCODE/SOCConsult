import { useEffect, useRef, useState } from "react";
import { api } from "../../api/apiClient";

// Shows the photo proof on the page itself. Browsers can block a new window that only opens after loading.
export default function ProofPreview({ path, label = "View Proof", disabled = false }) {
  const [state, setState] = useState({});
  const request = useRef(null), url = useRef("");
  const clear = () => { request.current?.abort(); if (url.current) URL.revokeObjectURL(url.current); url.current = ""; };
  useEffect(() => { setState({}); return clear; }, [path]);
  const toggle = async () => {
    clear();
    if (state.url) { setState({}); return; }
    const controller = new AbortController(); request.current = controller;
    setState({ loading: true });
    try {
      const { blob } = await api.download(path, { signal: controller.signal });
      if (controller.signal.aborted) return;
      url.current = URL.createObjectURL(blob);
      setState({ url: url.current });
    } catch { if (!controller.signal.aborted) setState({ error: "Unable to open the consultation proof. Please try again." }); }
  };
  return <div className="min-w-0">
    <button type="button" className="btn-secondary" aria-expanded={Boolean(state.url)} disabled={disabled || state.loading} onClick={toggle}>{state.loading ? "Opening proof..." : state.url ? "Hide Proof" : label}</button>
    {state.error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{state.error}</p>}
    {state.url && <div className="mt-3">
      <img src={state.url} alt="Photo proof of the consultation" className="max-h-96 max-w-full rounded-md border border-line bg-white object-contain" />
      <a className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700" href={state.url} download="consultation-proof">Download photo</a>
    </div>}
  </div>;
}
