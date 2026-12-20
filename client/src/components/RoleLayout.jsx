import useDialogFocus from "../hooks/useDialogFocus";
import { leaveForm } from "../hooks/useUnsavedChanges";
import {
  Bell,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import WorkspaceSwitcher from "./navigation/WorkspaceSwitcher";
import Brand from "./Brand";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/apiClient";
import PageErrorBoundary from "./PageErrorBoundary";
import ProfileImagePreview from "./profile/ProfileImagePreview";
import { formatPersonName } from "../utils/formatPersonName";

const SIDEBAR_PREFERENCE_KEY = "socconsult-sidebar-collapsed";

function SidebarTooltip({ label, enabled, children, className = "" }) {
  const [position, setPosition] = useState(null);
  const show = (event) => {
    if (!enabled || !window.matchMedia("(min-width: 1024px)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPosition({ left: rect.right + 12, top: rect.top + rect.height / 2 });
  };
  const hide = () => setPosition(null);

  return (
    <>
      <div
        className={className}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocusCapture={show}
        onBlurCapture={hide}
      >
        {children}
      </div>
      {position &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-[100] -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-3 py-2 text-xs font-semibold text-white shadow-xl"
            style={{ left: position.left, top: position.top }}
          >
            {label}
          </div>,
          document.body,
        )}
    </>
  );
}

export default function RoleLayout({ role, navigation, workspaceLabel, notificationsPath }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [desktop, setDesktop] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const drawerRef = useRef(null);
  const contentRef = useRef(null);
  useDialogFocus(drawerRef, { open: open && !desktop, onClose: () => setOpen(false) });
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const change = () => { setDesktop(query.matches); if (query.matches) setOpen(false); };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (contentRef.current) contentRef.current.inert = open && !desktop;
    return () => { if (contentRef.current) contentRef.current.inert = false; };
  }, [open, desktop]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_PREFERENCE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [unread, setUnread] = useState(0);
  const location = useLocation();
  const compactStudentHeader =
    role === "student" &&
    ["/student/account", "/student/notifications", "/student/history"].includes(
      location.pathname,
    );
  const navigate = useNavigate();
  const currentPage =
    navigation.find(({ path, activePaths = [] }) => location.pathname === path.split("?")[0] || activePaths.includes(location.pathname))?.label ||
    ({ "/dean/appointments": "Appointments Management", "/dean/audit-logs": "Audit Logs", "/dean/faculty/calendar": "Consultation Calendar" }[location.pathname] ||
      (location.pathname.startsWith("/dean/attendance-review/") ? "Attendance Review" : "Dashboard"));
  // The Notifications page refreshes itself and reports the unread count, so it is not asked twice.
  const onNotifications = location.pathname === (notificationsPath || `/${role}/notifications`).split("?")[0];
  const displayName = formatPersonName(user);
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_PREFERENCE_KEY, String(sidebarCollapsed));
    } catch {
      // The sidebar remains usable when storage is unavailable.
    }
  }, [sidebarCollapsed]);
  useEffect(() => {
    const load = () =>
      api("/notifications?limit=1")
        .then((data) => {
          const count = Number(data?.unreadCount);
          setUnread(Number.isFinite(count) && count > 0 ? Math.floor(count) : 0);
        })
        .catch(() => {});
    const handleNotificationsUpdated = (event) => {
      const nextUnreadCount = Number(event.detail?.unreadCount);
      if (Number.isFinite(nextUnreadCount)) setUnread(nextUnreadCount);
      else load();
    };
    window.addEventListener(
      "notifications:updated",
      handleNotificationsUpdated,
    );
    let timer;
    if (!onNotifications) {
      load();
      window.addEventListener("focus", load);
      timer = setInterval(load, 15000);
    }
    return () => {
      clearInterval(timer);
      window.removeEventListener(
        "notifications:updated",
        handleNotificationsUpdated,
      );
      window.removeEventListener("focus", load);
    };
  }, [onNotifications]);
  const signOut = () => leaveForm(() => {
    void logout();
    navigate("/", { replace: true });
  });
  return (
    <div className="flex min-h-screen w-full min-w-0 max-w-full bg-cream text-ink">
      <button
        type="button"
        onClick={() => document.getElementById("main-content")?.focus()}
        className="btn-primary sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60]"
      >
        Skip to content
      </button>
      <button
        aria-label="Close navigation"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-ink/60 transition-opacity duration-200 lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside ref={drawerRef} id="workspace-navigation" tabIndex={-1}
        inert={!desktop && !open}
        role={!desktop && open ? "dialog" : undefined}
        aria-modal={!desktop && open ? true : undefined}
        aria-label="Workspace navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(18rem,calc(100vw-2rem))] max-w-full flex-col overflow-hidden bg-white text-ink transition-[width,transform] duration-200 lg:translate-x-0 lg:shadow-[inset_-1px_0_0_#e8ddd3] ${sidebarCollapsed ? "lg:w-20" : "lg:w-72"} ${open ? "translate-x-0 shadow-2xl" : "-translate-x-full"}`}
      >
        <div aria-hidden="true" className="pixel-divider shrink-0" />
        <div
          className={`relative flex h-20 shrink-0 items-center justify-between border-b border-line px-5 ${sidebarCollapsed ? "lg:justify-center lg:px-2" : ""}`}
        >
          <div
            className={`flex min-w-0 items-center gap-2.5 ${sidebarCollapsed ? "lg:hidden" : ""}`}
          >
            <span
              aria-hidden="true"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-[4px] bg-maroon-800 font-display text-xs font-bold text-gold-300"
            >
              S
            </span>
            <Brand />
          </div>
          <button
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-600 transition-colors hover:bg-cream hover:text-ink lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <X aria-hidden="true" />
          </button>
          <SidebarTooltip
            label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            enabled
            className={`absolute top-1/2 hidden -translate-y-1/2 lg:block ${sidebarCollapsed ? "left-1/2 -translate-x-1/2" : "right-3"}`}
          >
            <button
              type="button"
              onClick={() => setSidebarCollapsed((value) => !value)}
              aria-label={
                sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
              }
              className="grid h-9 w-9 place-items-center rounded-md border border-line bg-white text-stone-600 transition-colors duration-150 hover:border-maroon-200 hover:bg-cream hover:text-maroon-800 focus-visible:ring-2 focus-visible:ring-maroon-200 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen aria-hidden="true" size={18} />
              ) : (
                <PanelLeftClose aria-hidden="true" size={18} />
              )}
            </button>
          </SidebarTooltip>
        </div>
        <SidebarTooltip
          label={`${formatPersonName(displayName)} — ${role === "dean" ? "Dean" : `${role[0].toUpperCase()}${role.slice(1)}`} Portal`}
          enabled={sidebarCollapsed}
        >
          <div
            className={`border-b border-line px-5 py-4 ${sidebarCollapsed ? "lg:px-2" : ""}`}
          >
            <div
              className={`flex items-center gap-3 ${sidebarCollapsed ? "lg:justify-center" : ""}`}
            >
              <ProfileImagePreview
                user={user}
                className="h-11 w-11 shrink-0 rounded-md bg-gold-300 font-display font-bold text-maroon-900"
              />
              <div
                className={`min-w-0 flex-1 ${sidebarCollapsed ? "lg:hidden" : ""}`}
              >
                <p className="whitespace-normal break-normal text-sm font-semibold leading-5 text-ink">
                  {formatPersonName(displayName)}
                </p>
                <p className="mt-0.5 text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                  {role === "dean"
                    ? "Dean Portal"
                    : `${role[0].toUpperCase()}${role.slice(1)} Portal`}
                </p>
              </div>
            </div>
          </div>
        </SidebarTooltip>
        {role === "dean" && <div className="border-b border-line px-5 py-3 sm:hidden"><WorkspaceSwitcher /></div>}
        <nav className="scrollbar-hide scroll-shade mr-px min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
          {navigation.map(({ icon: Icon, label, path, activePaths = [] }) => (
            <SidebarTooltip key={path} label={label} enabled={sidebarCollapsed}>
              <NavLink
                to={path}
                aria-current={activePaths.includes(location.pathname) ? "page" : undefined}
                aria-label={label === "Notifications" ? `${label}, ${unread} unread` : label}
                className={({ isActive }) =>
                  `relative flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-maroon-200 ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""} ${isActive || activePaths.includes(location.pathname) ? "bg-maroon-50 font-semibold text-maroon-800" : "font-medium text-stone-600 hover:bg-cream hover:text-ink"}`
                }
              >
                <Icon size={19} aria-hidden="true" className="shrink-0" />
                <span className={sidebarCollapsed ? "lg:hidden" : ""}>
                  {label}
                </span>
                {label === "Notifications" && unread > 0 && (
                  <span
                    className={`ml-auto rounded-full bg-gold-300 px-2 py-0.5 text-xs font-bold text-ink ${sidebarCollapsed ? "lg:absolute lg:right-1 lg:top-1 lg:h-2 lg:w-2 lg:p-0 lg:text-transparent" : ""}`}
                  >
                    {unread}<span className="sr-only"> unread notifications</span>
                  </span>
                )}
              </NavLink>
            </SidebarTooltip>
          ))}
        </nav>
        <div className="mt-auto border-t border-line p-3">
          <SidebarTooltip label="Sign Out" enabled={sidebarCollapsed}>
            <button
              onClick={signOut}
              aria-label="Sign Out"
              className={`flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-stone-600 transition-colors duration-200 hover:bg-maroon-50 hover:text-maroon-800 focus-visible:ring-2 focus-visible:ring-maroon-200 ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""}`}
            >
              <LogOut aria-hidden="true" size={19} />
              <span className={sidebarCollapsed ? "lg:hidden" : ""}>
                Sign Out
              </span>
            </button>
          </SidebarTooltip>
        </div>
      </aside>
      <div ref={contentRef}
        className={`box-border w-full min-w-0 max-w-full flex-1 transition-[padding] duration-200 ${sidebarCollapsed ? "lg:pl-20" : "lg:pl-72"}`}
      >
        <div aria-hidden="true" className="pixel-divider" />
        <header
          className={`sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-cream/95 backdrop-blur-sm md:min-h-20 md:px-6 xl:px-7 ${role === "dean" ? "md:py-1.5" : "md:py-3"} ${compactStudentHeader ? "min-h-16 px-4 py-2" : "min-h-20 px-3 py-3 min-[360px]:px-4 sm:px-5"}`}
        >
          <button
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="workspace-navigation"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-line bg-white text-ink shadow-sm transition-colors hover:border-maroon-200 hover:text-maroon-800 lg:hidden"
          >
            <Menu aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className={`truncate font-display text-base font-bold tracking-[-0.04em] text-ink ${compactStudentHeader ? "md:hidden" : "max-[359px]:hidden sm:hidden"}`}>
              SOC<span className="text-gold-600">Consult</span>
            </p>
            <p className="eyebrow max-[359px]:tracking-[0.1em]">
              {workspaceLabel || `${role} workspace`}
            </p>
            <p
              className={`mt-0.5 whitespace-normal font-display text-base font-semibold leading-5 tracking-[-0.02em] text-ink sm:text-lg sm:leading-6 ${compactStudentHeader ? "hidden md:block" : ""}`}
            >
              {currentPage}
            </p>
          </div>
          {role === "dean" && <div className="hidden sm:block sm:max-w-56"><WorkspaceSwitcher /></div>}
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <NavLink
              to={notificationsPath || `/${role}/notifications`}
              aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications, none unread"}
              className="relative grid h-11 w-11 place-items-center rounded-md border border-line bg-white text-stone-600 shadow-sm transition-colors hover:border-maroon-200 hover:text-maroon-800"
            >
              <Bell size={19} aria-hidden="true" />
              {unread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-cream bg-maroon-800" />
              )}
            </NavLink>
            <ProfileImagePreview
              user={user}
              className="h-11 w-11 rounded-md bg-maroon-800 font-display font-bold text-gold-300 shadow-sm"
            />
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className={`box-border mx-auto w-full focus:outline-none min-w-0 max-w-[1600px] ${compactStudentHeader ? "p-4 md:p-6 xl:p-8" : "p-3 min-[360px]:p-4 sm:p-5 md:p-6 xl:p-8"}`}>
          <div className="w-full min-w-0 max-w-full">
            <PageErrorBoundary key={location.pathname} dashboard={`/${role}/dashboard`}>
              <Outlet />
            </PageErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
