import { useEffect, useRef, useState } from "react";
import { api } from "../../api/apiClient";
import { studentAvailabilityError } from "../../utils/studentUiErrors";
import { manilaInputNow } from "../../utils/formatDateTime";
import useUnsavedChanges, { leaveForm } from "../../hooks/useUnsavedChanges";

const emptyForm = { startAt: "", endAt: "", isActive: true };

const manilaInputValue = (value) => {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};

const formFor = (editing) => editing
  ? {
      startAt: manilaInputValue(editing.startAt),
      endAt: manilaInputValue(editing.endAt),
      isActive: Boolean(editing.isActive),
    }
  : emptyForm;

const toManilaTimestamp = (value) => `${value}:00+08:00`;

export default function StudentAvailabilityForm({ editing, onCancel, onSaved }) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    setForm(formFor(editing));
    setError("");
  }, [editing]);
  const unchanged = formFor(editing);
  useUnsavedChanges(Object.keys(form).some((key) => form[key] !== unchanged[key]));

  const submit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    setError("");
    const startAt = new Date(toManilaTimestamp(form.startAt));
    const endAt = new Date(toManilaTimestamp(form.endAt));
    if (!form.startAt || !form.endAt || !Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime())) {
      setError("Select valid start and end date/time values.");
      return;
    }
    if (endAt <= startAt) {
      setError("End date/time must be later than start date/time.");
      return;
    }
    if (startAt <= new Date()) {
      setError("Start date/time must be in the future.");
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      const data = await api(editing ? `/student-availability/${editing._id}` : "/student-availability", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify({
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          isActive: form.isActive,
        }),
      });
      setForm(emptyForm);
      await onSaved(data.message);
    } catch (requestError) {
      setError(studentAvailabilityError(requestError, "Unable to save availability. Check the dates and try again."));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <section className="surface-card p-4 sm:p-6">
      <h2 className="section-title">{editing ? "Edit Availability" : "Add Availability"}</h2>
      <p className="mt-1 text-xs leading-5 text-stone-500">Add an optional preferred period using Philippine time.</p>
      {error && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <form onSubmit={submit} className="mt-4 min-w-0 space-y-4">
        <label className="block min-w-0 text-sm font-semibold text-ink">
          <span className="required-label">Start date/time</span>
          <input className="field mt-1.5 block w-full min-w-0" type="datetime-local" min={manilaInputNow()} required value={form.startAt} onChange={(event) => setForm({ ...form, startAt: event.target.value })} />
        </label>
        <label className="block min-w-0 text-sm font-semibold text-ink">
          <span className="required-label">End date/time</span>
          <input className="field mt-1.5 block w-full min-w-0" type="datetime-local" min={form.startAt || manilaInputNow()} required value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} />
        </label>
        <label className="flex min-h-11 items-center gap-2.5 text-sm text-stone-700">
          <input className="h-4 w-4 accent-maroon-800" type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
          Active preferred period
        </label>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving..." : editing ? "Save Changes" : "Add Availability"}</button>
          {editing && <button className="btn-secondary" type="button" onClick={() => leaveForm(onCancel)}>Cancel</button>}
        </div>
      </form>
    </section>
  );
}
