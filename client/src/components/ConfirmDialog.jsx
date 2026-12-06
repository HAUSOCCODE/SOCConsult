import useDialogFocus from "../hooks/useDialogFocus";
import { useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function ConfirmDialog({
  open,
  title,
  message,
  supportingText,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  loadingLabel,
  variant = "danger",
  loading = false,
  onConfirm,
  onCancel,
  inputLabel,
  inputRequired = false,
  inputError,
  inputValue = "",
  onInputChange,
  inputPlaceholder,
  inputMaxLength = 500,
  portalTarget,
}) {
  const titleId = useId();
  const descriptionId = useId();
  const inputErrorId = useId();
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, { open, onClose: onCancel, busy: loading, initialFocus: inputLabel ? "textarea" : "button" });

  if (!open) return null;
  const confirmClass =
    variant === "danger"
      ? "bg-red-700 hover:bg-red-800 focus-visible:ring-red-200"
      : "bg-maroon-800 hover:bg-maroon-700 focus-visible:ring-maroon-200";

  return createPortal(
    <div
      className="fixed inset-0 z-[11000] flex h-[100dvh] w-full min-w-0 items-center justify-center bg-ink/55 p-3 sm:p-4"
      onMouseDown={(event) =>
        event.target === event.currentTarget && !loading && onCancel()
      }
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        aria-busy={loading}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onMouseDown={(event) => event.stopPropagation()}
        className="content-wrap max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]"
      >
        <div aria-hidden="true" className="pixel-divider" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="min-w-0 break-words pt-2 font-display text-xl font-semibold tracking-[-0.03em] text-ink">
              {title}
            </h2>
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              aria-label="Close confirmation dialog"
              className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink focus-visible:ring-2 focus-visible:ring-maroon-200 disabled:opacity-50"
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          <div id={descriptionId} className="mt-2 space-y-2 text-sm leading-6 text-stone-600">
            <p>{message}</p>
            {supportingText && <p>{supportingText}</p>}
          </div>
          {inputLabel && (
            <label className="mt-5 block text-sm font-semibold text-ink">
              {inputLabel}
              <textarea required={inputRequired} aria-invalid={Boolean(inputError)} aria-describedby={inputError ? inputErrorId : undefined}
                value={inputValue}
                onChange={(event) => onInputChange?.(event.target.value)}
                disabled={loading}
                maxLength={inputMaxLength}
                rows={4}
                placeholder={inputPlaceholder}
                className="field mt-2 min-h-24 resize-y"
              />
              {inputError && <span id={inputErrorId} role="alert" className="mt-1 block text-sm text-red-700">{inputError}</span>}
            </label>
          )}
          <div className="mt-6 flex flex-col-reverse gap-3 min-[420px]:flex-row min-[420px]:justify-end">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="btn-secondary h-11 w-full min-[420px]:w-auto"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className={`inline-flex h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold text-white shadow-sm transition-colors focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60 min-[420px]:w-auto ${confirmClass}`}
            >
              {loading ? loadingLabel || `${confirmLabel}ing...` : confirmLabel}
            </button>
          </div>
        </div>
      </section>
    </div>,
    portalTarget || document.body,
  );
}
