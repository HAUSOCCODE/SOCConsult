import { useRef } from "react";
import { createPortal } from "react-dom";
import useDialogFocus from "../../hooks/useDialogFocus";

export default function DetailLoadingDialog({ children, onClose, opener, title = "Consultation details" }) {
  const ref = useRef(null);
  useDialogFocus(ref, { onClose, restoreTarget: opener });
  return createPortal(<div className="fixed inset-0 z-[9999] flex items-center justify-center bg-ink/55 p-3">
    <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="loading-detail-title" className="max-h-[90dvh] w-full max-w-xl overflow-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]">
      <div aria-hidden="true" className="pixel-divider" />
      <div className="p-5 sm:p-6">
        <h2 id="loading-detail-title" className="font-display text-xl font-semibold tracking-[-0.03em] text-ink">{title}</h2>
        <div className="mt-4 space-y-3 text-sm text-stone-600" role="status">{children}</div>
      </div>
    </section>
  </div>, document.body);
}
