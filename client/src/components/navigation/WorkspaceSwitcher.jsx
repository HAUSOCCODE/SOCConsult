import { useLocation, useNavigate } from "react-router-dom";
import { deanWorkspace } from "../../utils/deanWorkspace";

export default function WorkspaceSwitcher() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <label className="block min-w-0 text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
      Workspace
      <select
        className="mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-md border border-line bg-white px-2.5 py-2 text-sm font-medium tracking-normal text-ink shadow-[0_1px_2px_rgba(26,7,9,0.04)] hover:border-maroon-200 focus-visible:ring-2 focus-visible:ring-maroon-200"
        value={deanWorkspace(pathname, search)}
        onChange={(event) =>
          navigate(
            event.target.value === "faculty"
              ? "/dean/faculty/dashboard"
              : "/dean/dashboard",
          )
        }
      >
        <option value="management">Dean Management</option>
        <option value="faculty">My Faculty Workspace</option>
      </select>
    </label>
  );
}
