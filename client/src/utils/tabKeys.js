const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// Arrow keys, Home and End move between the tabs of a role="tablist" and open the one reached.
export function moveBetweenTabs(event) {
  const tabs = [...event.currentTarget.querySelectorAll('[role="tab"]:not(:disabled)')];
  const index = tabs.indexOf(document.activeElement);
  if (index < 0) return;
  const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1)
    : STEPS[event.key] ? tabs[(index + STEPS[event.key] + tabs.length) % tabs.length] : null;
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.click();
}
