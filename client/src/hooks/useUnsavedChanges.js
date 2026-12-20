import { useEffect, useRef } from "react";

// Every form that currently holds text nobody saved yet, with its own warning text if it has one.
const unsaved = new Map();
let ask = null;

export const hasUnsavedChanges = () => unsaved.size > 0;
export const unsavedChangesText = () => [...unsaved.values()].at(-1) || {};
export const forgetUnsavedChanges = () => unsaved.clear();
// UnsavedChangesGuard shows the question and hands over how to ask it.
export const connectUnsavedChangesGuard = (question) => {
  ask = question;
  return () => { if (ask === question) ask = null; };
};

// Runs an action that throws the form away (close, switch tab, log out), after asking if needed.
export function leaveForm(action) {
  if (unsaved.size && ask) ask(action);
  else action();
}

// Marks a form as holding unsaved text while `dirty` is true. The returned function
// forgets it at once, for a form that has just been saved and moves to another page.
export default function useUnsavedChanges(dirty, text) {
  const form = useRef({});
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => {
    if (!dirty) return undefined;
    const key = form.current;
    // The browser shows its own question when the tab is closed or reloaded.
    const warn = (event) => { if (unsaved.has(key)) event.preventDefault(); };
    unsaved.set(key, latest.current);
    window.addEventListener("beforeunload", warn);
    return () => { unsaved.delete(key); window.removeEventListener("beforeunload", warn); };
  }, [dirty]);
  return () => unsaved.delete(form.current);
}
