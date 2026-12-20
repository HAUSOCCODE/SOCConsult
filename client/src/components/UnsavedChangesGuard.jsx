import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import ConfirmDialog from "./ConfirmDialog";
import {
  connectUnsavedChangesGuard,
  forgetUnsavedChanges,
  hasUnsavedChanges,
  unsavedChangesText,
} from "../hooks/useUnsavedChanges";

// Asks before typed text is lost: when another page is opened (also with Back),
// or when a pop-up, a tab or the session is closed through leaveForm().
export default function UnsavedChangesGuard() {
  const [action, setAction] = useState(null);
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    hasUnsavedChanges() && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => connectUnsavedChangesGuard((next) => setAction(() => next)), []);
  const blocked = blocker.state === "blocked";
  const {
    title = "Leave without saving?",
    message = "What you typed hasn't been saved and will be lost.",
    confirmLabel = "Leave without saving",
    cancelLabel = "Keep editing",
  } = unsavedChangesText();

  return (
    <ConfirmDialog
      // A browser dialog covers everything outside it, so the question has to open inside it.
      portalTarget={document.querySelector("dialog[open]")}
      open={Boolean(action) || blocked}
      title={title}
      message={message}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      onCancel={() => {
        setAction(null);
        if (blocked) blocker.reset();
      }}
      onConfirm={() => {
        forgetUnsavedChanges();
        setAction(null);
        if (blocked) blocker.proceed();
        else action?.();
      }}
    />
  );
}
