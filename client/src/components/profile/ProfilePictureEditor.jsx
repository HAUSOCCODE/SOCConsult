import useDialogFocus from "../../hooks/useDialogFocus";
import { deanUiError } from "../../utils/deanUiErrors";
import { Pencil, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/apiClient";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import ProfileImagePreview from "./ProfileImagePreview";

const MAX_SIZE = 4 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedExtensions = new Set(["jpg", "jpeg", "png", "webp"]);

export default function ProfilePictureEditor({ compact = false }) {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [selection, setSelection] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(
    () => () => selection?.preview && URL.revokeObjectURL(selection.preview),
    [selection],
  );

  const dialogOpen = Boolean(selection || removing);
  useDialogFocus(dialogRef, { open: dialogOpen, busy, onClose: () => { if (!pending.current) resetDialog(); } });
  const resetDialog = () => {
    setSelection(null);
    setRemoving(false);
    if (inputRef.current) inputRef.current.value = "";
  };
  const close = () => {
    if (!pending.current) resetDialog();
  };
  const choose = (event) => {
    const file = event.target.files?.[0];
    if (!file || pending.current) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!allowedTypes.has(file.type) || !allowedExtensions.has(extension)) {
      toast.error("Please select a valid image file.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_SIZE) {
      toast.error("Profile picture must be 4 MB or smaller.");
      event.target.value = "";
      return;
    }
    setSelection({ file, preview: URL.createObjectURL(file) });
  };
  const save = async () => {
    if (!selection || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const body = new FormData();
      body.append("photo", selection.file);
      const data = await api("/auth/me/profile-picture", {
        method: "PATCH",
        body,
      });
      if (!mounted.current) return;
      updateUser(data.user);
      toast.success("Profile picture updated successfully.");
      pending.current = false;
      setBusy(false);
      resetDialog();
    } catch (error) {
      if (!mounted.current) return;
      toast.error(deanUiError(error, "avatar"));
      pending.current = false;
      setBusy(false);
    }
  };
  const remove = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const data = await api("/auth/me/profile-picture", { method: "DELETE" });
      if (!mounted.current) return;
      updateUser(data.user);
      toast.success("Profile picture removed successfully.");
      pending.current = false;
      setBusy(false);
      resetDialog();
    } catch (error) {
      if (!mounted.current) return;
      toast.error(deanUiError(error, "avatar"));
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <div className={compact ? "flex shrink-0 flex-col items-center gap-2" : "flex shrink-0 flex-col items-center gap-3"}>
        <div className="relative">
          <ProfileImagePreview
            user={user}
            className={compact ? "h-16 w-16 rounded-xl bg-maroon-800 text-2xl font-bold text-gold-300 ring-1 ring-maroon-100 sm:h-20 sm:w-20" : "h-24 w-24 rounded-2xl bg-maroon-800 text-3xl font-bold text-gold-300 shadow-lg ring-4 ring-maroon-100 md:h-20 md:w-20"}
          />
          {!compact && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            aria-label="Change profile photo"
            className="absolute -bottom-2.5 -right-2.5 grid h-11 w-11 place-items-center rounded-full md:hidden"
          >
            <span className="grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-maroon-800 shadow-md"><Pencil size={14} aria-hidden="true" /></span>
          </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={compact ? "min-h-9 rounded-md px-2 text-xs font-semibold text-maroon-800 hover:bg-maroon-50 focus-visible:ring-2 focus-visible:ring-maroon-200 max-md:min-h-11" : "btn-action-sm gap-1.5"}
        >
          {!compact && <Pencil size={13} aria-hidden="true" className="md:hidden" />}
          Change Photo
        </button>
        {user.profilePicture && (
          <button
            type="button"
            onClick={() => setRemoving(true)}
            className={compact ? "min-h-9 rounded-md px-2 text-xs font-semibold text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-200 max-md:min-h-11" : "btn-danger-action-sm"}
          >
            Remove Photo
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          aria-label="Choose profile photo"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={choose}
          className="sr-only"
        />
      </div>
      {(selection || removing) &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-ink/55 p-3 sm:p-4"
            onMouseDown={(event) =>
              event.target === event.currentTarget && close()
            }
          >
            <section
              ref={dialogRef}
              tabIndex={-1}
              aria-busy={busy}
              role="dialog"
              aria-modal="true"
              aria-labelledby="profile-picture-title"
              onMouseDown={(event) => event.stopPropagation()}
              className="max-h-[calc(100dvh-1.5rem)] w-full min-w-0 max-w-md overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)] sm:max-h-[90vh]"
            >
              <div aria-hidden="true" className="pixel-divider" />
              <div className="p-4 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <h2
                  id="profile-picture-title"
                  className="pt-2 font-display text-xl font-semibold tracking-[-0.03em] text-ink"
                >
                  {removing
                    ? "Remove Profile Picture?"
                    : "Change Profile Picture"}
                </h2>
                <button
                  type="button"
                  aria-label="Close profile picture dialog"
                  disabled={busy}
                  onClick={() => close()}
                  className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink disabled:opacity-50"
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              {busy && <p role="status" className="text-sm text-stone-600">{removing ? "Removing profile picture..." : "Uploading profile picture..."}</p>}
              {removing ? (
                <p className="mt-4 text-sm leading-6 text-stone-600">
                  Your profile will return to the default initial avatar.
                </p>
              ) : (
                <div className="mt-6 grid place-items-center">
                  <img
                    src={selection.preview}
                    alt="Selected profile preview"
                    className="h-56 w-56 max-w-full rounded-[10px] object-cover shadow-md ring-1 ring-line"
                  />
                </div>
              )}
              </div>
              <div className="flex flex-col-reverse gap-3 border-t border-line bg-cream/60 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => close()}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={removing ? remove : save}
                  className={
                    removing
                      ? "inline-flex min-h-11 items-center justify-center rounded-md bg-red-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-800 disabled:opacity-60"
                      : "btn-primary disabled:opacity-60"
                  }
                >
                  {busy
                    ? removing
                      ? "Removing..."
                      : "Uploading..."
                    : removing
                      ? "Remove"
                      : "Save Photo"}
                </button>
              </div>
            </section>
          </div>,
          window.document.body,
        )}
    </>
  );
}
