import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

// Copies filters into the address so they are still there after going Back.
// The current Back step is updated, so changing a filter adds no extra steps.
export default function useAddressFilters(values) {
  const navigate = useNavigate();
  const signature = JSON.stringify(values);
  useEffect(() => {
    // Read the live address: two groups of filters on one page may change together.
    const before = new URLSearchParams(window.location.search);
    const next = new URLSearchParams(before);
    for (const [name, value] of Object.entries(JSON.parse(signature))) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    if (next.toString() === before.toString()) return;
    navigate({ search: next.toString(), hash: window.location.hash }, { replace: true, preventScrollReset: true });
  }, [signature]);
}

// Page 1 is the default, so it stays out of the address.
export const pageInAddress = (page) => (page > 1 ? String(page) : "");
export const pageFromAddress = (params, name = "page") => {
  const value = params.get(name) || "";
  return /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
};
export const dateFromAddress = (params, name) => {
  const value = params.get(name) || "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
};
