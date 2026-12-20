import { formatManilaDisplay } from "../../utils/formatDateTime";
import ResponsiveTable from "../ResponsiveTable";
import useDialogFocus from "../../hooks/useDialogFocus";
import {
  Bell,
  CalendarDays,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  ChevronUp,
  Clock3,
  Eye,
  Mail,
  MailOpen,
  Trash2,
  UserRound,
  X,
  XCircle,
} from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/apiClient";
import { EmptyState, ErrorState, Loading, StatusBadge } from "../UI";
import Pagination from "../Pagination";
import { useToast } from "../../context/ToastContext";
import ConfirmDialog from "../ConfirmDialog";
import { formatPersonNameInNotification } from "../../utils/formatPersonName";
import { useNavigate } from "react-router-dom";
import { isRecoverableStudentError, safeStudentError } from "../../utils/studentUiErrors";

const ITEMS_PER_PAGE = 6;
const facultyNotificationDestination = (notification) => {
  const id = String(notification?.relatedEntityId || "");
  const path = notification?.actionUrl || "";
  // The API resolves event destinations for both the center and dashboards.
  return /^[a-f\d]{24}$/i.test(id) && /^faculty_/.test(notification?.type || "") &&
    /^\/(?:faculty|dean\/faculty)\/(?:consultations|requests|history)\?appointment=[a-f\d]{24}$/i.test(path) &&
    path.endsWith("?appointment=" + id) ? path : "";
};

const iconFor = (notification) => {
  if (/rejected|cancelled/i.test(notification.title || "")) return XCircle;
  if (/approved|completed/i.test(notification.title || ""))
    return CalendarCheck;
  if (/pending|rescheduled|request/i.test(notification.title || ""))
    return Clock3;
  return Bell;
};

const NotificationPageContext = createContext(null);
// Read notices on every page, not only the ones on screen. The unread count covers all notices,
// so with a category or the Unread filter the number is unknown and the actions stay available.
const countRead = (total, unreadCount, filter, category) =>
  category || filter === "Unread" ? null : filter === "Read" ? total : Math.max(0, total - unreadCount);
const hasAnyRead = (pagination, notifications) =>
  pagination?.readCount === null || Number(pagination?.readCount) > 0 || notifications.some((notification) => notification.isRead);
const nothingToManage = (pagination, notifications, unreadCount) =>
  notifications.length === 0 && !(unreadCount > 0) && !hasAnyRead(pagination, notifications);
export default function NotificationsPage(props) {
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [category, setCategory] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [refreshRequest, setRefreshRequest] = useState(0);
  const retry = () => setRefreshRequest(n => n + 1);
  return <NotificationPageContext.Provider value={{ pagination, setPagination, category, setCategory, actionBusy, setActionBusy, refreshRequest, retry }}><NotificationsPageContent {...props} /></NotificationPageContext.Provider>;
}
function NotificationsPageContent({
  compact = false,
  dean = false,
  student = false,
  faculty = false,
}) {
  const { setPagination, category, setCategory, actionBusy, setActionBusy, refreshRequest, retry } = useContext(NotificationPageContext);
  const requestVersion = useRef(0);
  const actionPending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const startAction = () => { if (actionPending.current) return false; actionPending.current = true; setActionBusy(true); ++requestVersion.current; return true; };
  const endAction = () => { actionPending.current = false; if (mounted.current) setActionBusy(false); };
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorRetryable, setErrorRetryable] = useState(true);
  const [filter, setFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [mutating, setMutating] = useState(false);
  const [markingUnread, setMarkingUnread] = useState(false);

  const load = (background = false) => {
    const request = ++requestVersion.current;
    if (!background) setLoading(true);
    setError("");
    return api(`/notifications?${new URLSearchParams({ page: String(currentPage), limit: String(ITEMS_PER_PAGE), readState: filter.toLowerCase(), ...(category && { category }) })}`)
      .then((data) => {
        if (request !== requestVersion.current) return;
        setPagination({ ...data.pagination, readCount: countRead(data.pagination.total, Number(data?.unreadCount) || 0, filter, category) });
        if (currentPage > Math.max(1, data.pagination.totalPages)) setCurrentPage(Math.max(1, data.pagination.totalPages));
        setNotifications(
          Array.isArray(data?.notifications) ? data.notifications : [],
        );
        setUnreadCount(Number(data?.unreadCount) || 0);
        // The sidebar badge takes its number from this page instead of asking the server again.
        refreshBadge(Number(data?.unreadCount) || 0);
      })
      .catch((requestError) => {
        if (request !== requestVersion.current) return;
        setErrorRetryable(isRecoverableStudentError(requestError));
        setError(safeStudentError(requestError, "Unable to load notifications. Please try again."));
      })
      .finally(() => { if (request === requestVersion.current) setLoading(false); });
  };
  const latestLoad = useRef(load);
  latestLoad.current = load;
  useEffect(() => {
    void load();
    const refresh = () => { if (!actionPending.current) void load(true); };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      ++requestVersion.current;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [currentPage, filter, category, refreshRequest]);

  const refreshBadge = (nextUnreadCount) =>
    window.dispatchEvent(
      Number.isFinite(nextUnreadCount)
        ? new CustomEvent("notifications:updated", {
            detail: { unreadCount: nextUnreadCount },
          })
        : new Event("notifications:updated"),
    );
  const read = async (id) => {
    if (!startAction()) return false;
    try {
      await api(`/notifications/${id}/read`, { method: "PUT" });
      refreshBadge();
      if (!mounted.current) return false;
      setNotifications((current) =>
        current.map((item) =>
          item._id === id
            ? { ...item, isRead: true, readAt: new Date().toISOString() }
            : item,
        ),
      );
      setSelected((current) =>
        current?._id === id
          ? { ...current, isRead: true, readAt: new Date().toISOString() }
          : current,
      );
      setUnreadCount((current) => Math.max(0, current - 1));
      toast.success("Notifications updated.");
      if (mounted.current) await latestLoad.current(true);
      return true;
    } catch {
      if (mounted.current) {
        toast.error("Unable to update this notification. Refresh before trying again.");
      }
      return false;
    } finally { endAction(); }
  };
  const readAll = async () => {
    if (!startAction()) return;
    try {
      await api("/notifications/read-all", { method: "PUT" });
      if (!mounted.current) return;
      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          isRead: true,
          readAt: item.readAt || new Date().toISOString(),
        })),
      );
      setUnreadCount(0);
      toast.success("All notifications marked as read.");
      refreshBadge();
      if (mounted.current) await latestLoad.current(true);
    } catch {
      toast.error("Unable to update notifications. Refresh before trying again.");
    } finally { endAction(); }
  };
  const unreadAll = async () => {
    if (!startAction()) return;
    setMarkingUnread(true);
    try {
      const data = await api("/notifications/unread-all", { method: "PUT" });
      if (!mounted.current) return;
      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          isRead: false,
          readAt: undefined,
        })),
      );
      setSelected((current) =>
        current ? { ...current, isRead: false, readAt: undefined } : current,
      );
      const nextUnreadCount = Number(data?.unreadCount) || notifications.length;
      setUnreadCount(nextUnreadCount);
      toast.success("All notifications marked as unread.");
      refreshBadge(nextUnreadCount);
      if (mounted.current) await latestLoad.current(true);
    } catch {
      toast.error("Unable to update notifications. Refresh before trying again.");
    } finally {
      if (mounted.current) setMarkingUnread(false);
      endAction();
    }
  };
  const confirmDelete = (notification) => { if (!actionPending.current) setConfirmation({ type: "delete", notification }); };
  const confirmClear = (scope) => { if (!actionPending.current) setConfirmation({ type: scope }); };
  const performConfirmedAction = async () => {
    if (!confirmation || !startAction()) return;
    setMutating(true);
    try {
      if (confirmation.type === "delete") {
        const notification = confirmation.notification;
        await api(`/notifications/${notification._id}`, { method: "DELETE" });
        if (!mounted.current) return;
        setNotifications((current) =>
          current.filter((item) => item._id !== notification._id),
        );
        if (!notification.isRead)
          setUnreadCount((current) => Math.max(0, current - 1));
        if (selected?._id === notification._id) setSelected(null);
        toast.success("Notification deleted.");
      } else if (confirmation.type === "read") {
        await api("/notifications/read", { method: "DELETE" });
        if (!mounted.current) return;
        setNotifications((current) =>
          current.filter((notification) => !notification.isRead),
        );
        if (selected?.isRead) setSelected(null);
        toast.success("Read notifications cleared.");
      } else {
        await api("/notifications", { method: "DELETE" });
        if (!mounted.current) return;
        setNotifications([]);
        setUnreadCount(0);
        setSelected(null);
        toast.success("All notifications cleared.");
      }
      setConfirmation(null);
      refreshBadge();
      if (mounted.current) await latestLoad.current(true);
    } catch {
      toast.error(
        confirmation.type === "delete"
          ? "Unable to confirm deletion. Refresh notifications before trying again."
          : "Unable to confirm clearing notifications. Refresh before trying again.",
      );
    } finally {
      if (mounted.current) setMutating(false);
      endAction();
    }
  };

  if (error && notifications.length === 0)
    return (
      <div className="space-y-5">
        <header className="min-w-0">
          <p className="eyebrow">{dean ? "Dean" : faculty ? "Faculty" : "Student"} · Notifications</p>
          <h1 className="page-title mt-2">Notifications</h1>
        </header>
        <ErrorState message={error} onRetry={() => load()} retryable={errorRetryable} />
      </div>
    );
  if (compact)
    return (
      <>
        {actionBusy && <p role="status" className="sr-only">Updating notifications...</p>}
        {student || faculty ? (
          <StudentNotificationsContent
            notifications={notifications}
            unreadCount={unreadCount}
            loading={loading}
            error={error}
            filter={filter}
            setFilter={setFilter}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            selected={selected}
            setSelected={setSelected}
            read={read}
            readAll={readAll}
            unreadAll={unreadAll}
            markingUnread={markingUnread}
            confirmDelete={confirmDelete}
            confirmClear={confirmClear}
            faculty={faculty}
          />
        ) : (
          <CompactNotifications
            notifications={notifications}
            unreadCount={unreadCount}
            loading={loading}
            error={error}
            filter={filter}
            setFilter={setFilter}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            selected={selected}
            setSelected={setSelected}
            read={read}
            readAll={readAll}
            unreadAll={unreadAll}
            markingUnread={markingUnread}
            confirmDelete={confirmDelete}
            confirmClear={confirmClear}
            dean={dean}
          />
        )}
        {confirmation && (
          <DeleteConfirmationModal
            action={confirmation.type}
            loading={mutating}
            onCancel={() => !mutating && setConfirmation(null)}
            onConfirm={performConfirmedAction}
          />
        )}
      </>
    );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="mt-2 text-sm text-stone-600">
            Stay updated with your activities.
          </p>
        </div>
        <NotificationActions
          notifications={notifications}
          unreadCount={unreadCount}
          onReadAll={readAll}
          onUnreadAll={unreadAll}
          markingUnread={markingUnread}
          onClear={confirmClear}
        />
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error} {errorRetryable && <button type="button" className="inline-flex min-h-11 items-center font-semibold underline" onClick={retry}>Retry</button>}
        </p>
      )}
      {loading ? (
        <Loading message="Loading notifications..." />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="No notifications yet."
          text="Updates about your consultations will appear here."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((notification) => {
            const Icon = iconFor(notification);
            const createdAt = new Date(notification.createdAt);
            return (
              <article
                key={notification._id}
                className={`rounded-2xl border p-5 shadow-sm ${notification.isRead ? "border-line bg-white" : "border-gold-300 bg-gold-50"}`}
              >
                <div className="flex gap-4">
                  <span
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${notification.isRead ? "bg-stone-100 text-stone-600" : "bg-maroon-800 text-gold-300"}`}
                  >
                    <Icon aria-hidden="true" size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h2
                        className={`${notification.isRead ? "font-semibold" : "font-bold"} text-ink`}
                      >
                        {notification.title || "SOCConsult Notification"}
                      </h2>
                      {!notification.isRead && (
                        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-gold-500" />
                      )}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-stone-600">
                      {formatPersonNameInNotification(notification.message) ||
                        "A SOCConsult activity was updated."}
                    </p>
                    <p className="mt-2 text-xs text-stone-500">
                      {Number.isNaN(createdAt.getTime())
                        ? "Date unavailable"
                        : formatManilaDisplay(createdAt, undefined, "timestamp")}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-4">
                      {!notification.isRead && (
                        <button
                          type="button"
                          onClick={() => read(notification._id)}
                          className="text-sm font-bold text-maroon-800"
                        >
                          Mark as Read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => confirmDelete(notification)}
                        className="text-sm font-bold text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {confirmation && (
        <DeleteConfirmationModal
          action={confirmation.type}
          loading={mutating}
          onCancel={() => !mutating && setConfirmation(null)}
          onConfirm={performConfirmedAction}
        />
      )}
    </div>
  );
}

function CategoryFilter({ setCurrentPage }) {
  const { category, setCategory } = useContext(NotificationPageContext);
  return (
    <label className="flex w-full min-w-0 items-center gap-2 text-sm font-semibold text-ink sm:w-auto">Category
      <select aria-label="Notification category" className="field h-11 min-w-0 flex-1 sm:w-auto sm:min-w-[12rem] md:h-9" value={category} onChange={event => { setCategory(event.target.value); setCurrentPage(1); }}>
        <option value="">All categories</option>
        {["Management", "Consultation", "Attendance", "Report"].map(value => <option key={value}>{value}</option>)}
      </select>
    </label>
  );
}

function StudentNotificationsContent({
  notifications,
  unreadCount,
  loading,
  error,
  filter,
  setFilter,
  currentPage,
  setCurrentPage,
  selected,
  setSelected,
  read,
  readAll,
  unreadAll,
  markingUnread,
  confirmDelete,
  confirmClear,
  faculty = false,
}) {
  const navigate = useNavigate();
  const [expandedNotificationId, setExpandedNotificationId] = useState(null);
  const { pagination, category, actionBusy, retry } = useContext(NotificationPageContext);
  const shown = notifications;
  const totalPages = Math.max(1, pagination.totalPages);
  const safePage = Math.min(currentPage, totalPages);
  const pageNotifications = notifications;

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, setCurrentPage, totalPages]);

  useEffect(() => {
    setExpandedNotificationId(null);
  }, [filter]);

  useEffect(() => {
    if (
      expandedNotificationId &&
      !pageNotifications.some(
        (notification) => notification._id === expandedNotificationId,
      )
    ) {
      setExpandedNotificationId(null);
    }
  }, [expandedNotificationId, pageNotifications]);

  const open = (notification) => {
    // The notice opens even when marking it as read fails.
    if (!notification.isRead) void read(notification._id);
    const facultyDestination = facultyNotificationDestination(notification);
    const safeStudentPath = /^\/student\/(?:consultations|history)\?appointment=[a-f\d]{24}$/i;
    const safeFacultyPath = /^\/(?:faculty|dean\/faculty)\/(?:consultations|requests|history)\?appointment=[a-f\d]{24}$/i;
    if (!faculty && safeStudentPath.test(notification.actionUrl || "")) {
      navigate(notification.actionUrl);
      return;
    }
    if (faculty && safeFacultyPath.test(facultyDestination)) {
      navigate(facultyDestination);
      return;
    }
    setSelected(notification);
  };
  const date = (value) => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? "Date unavailable"
      : formatManilaDisplay(parsed, {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }, "timestamp");
  };
  const typeLabel = (notification) =>
    notification.type
      ? notification.category || notification.type.charAt(0).toUpperCase() + notification.type.slice(1)
      : "Update";
  const notificationDateParts = (value) => {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return { month: "---", day: "--", year: "" };
    }
    return {
      month: formatManilaDisplay(parsed, { month: "short" }, "timestamp").toUpperCase(),
      day: formatManilaDisplay(parsed, { day: "2-digit" }, "timestamp"),
      year: formatManilaDisplay(parsed, { year: "numeric" }, "timestamp"),
    };
  };
  const changePage = (page) => {
    setExpandedNotificationId(null);
    setCurrentPage(page);
  };
  const emptyCopy = category
    ? { title: "No notifications match these filters.", text: "Choose another category or read status." }
    : filter === "Unread"
      ? { title: "You're all caught up.", text: "No unread notifications." }
      : filter === "Read"
        ? {
            title: "No read notifications found.",
            text: "Notifications you read will appear here.",
          }
        : {
            title: "No notifications yet.",
            text: "Updates about your consultations will appear here.",
          };

  return (
    <div className={`${faculty ? "faculty-notifications pb-20 md:pb-16" : "student-notifications pb-16 md:pb-0"} w-full min-w-0 max-w-full space-y-4 sm:space-y-5`}>
      {!faculty && <div className="student-notifications-heading flex min-w-0 flex-col gap-4">
        <div className="min-w-0">
          <p className="eyebrow">Student · Notifications</p>
          <h1 className="page-title mt-2">
            Notifications
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-600 md:text-[15px]">
            Stay updated with your consultation activities.
          </p>
        </div>
        <StudentNotificationActions
          notifications={notifications}
          unreadCount={unreadCount}
          onReadAll={readAll}
          onUnreadAll={unreadAll}
          markingUnread={markingUnread}
          onClear={confirmClear}
        />
      </div>}
      {faculty && <header className="min-w-0">
        <p className="eyebrow">Faculty · Notifications</p>
        <h1 className="page-title mt-2">
          Notifications
        </h1>
      </header>}

      <div className="flex flex-wrap items-center gap-3">
      <div className={faculty ? "flex w-auto min-w-0 gap-2" : "flex w-full min-w-0 gap-2 md:w-auto"}>
        {["All", "Unread", "Read"].map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              setExpandedNotificationId(null);
              setFilter(name);
              setCurrentPage(1);
            }}
            aria-pressed={filter === name}
            className={faculty ? `min-h-11 min-w-0 rounded-md border px-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-maroon-200 md:min-h-9 ${filter === name ? "border-maroon-800 bg-maroon-800 text-white shadow-sm" : "border-line bg-white text-stone-700 hover:border-maroon-200 hover:text-maroon-800"}` : `min-h-11 min-w-0 flex-1 rounded-md border px-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-maroon-200 md:min-h-9 md:min-w-20 md:flex-none ${filter === name ? "border-maroon-800 bg-maroon-800 text-white shadow-sm" : "border-line bg-white text-stone-700 hover:border-maroon-200 hover:text-maroon-800"}`}
          >
            {name}
          </button>
        ))}
      </div>
      <CategoryFilter setCurrentPage={setCurrentPage} />
      {faculty && <StudentNotificationActions
          notifications={notifications}
          unreadCount={unreadCount}
          onReadAll={readAll}
          onUnreadAll={unreadAll}
          markingUnread={markingUnread}
          onClear={confirmClear}
          faculty
        />}
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <Loading message="Loading notifications..." />
      ) : shown.length === 0 ? (
        <EmptyState title={emptyCopy.title} text={emptyCopy.text} />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className={`${faculty ? "hidden md:block" : "student-notifications-table"} min-w-0`}>
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-line bg-cream text-xs font-semibold uppercase tracking-[0.1em] text-stone-600">
                <tr>
                  <th scope="col" className="w-[16%] px-2 py-3 min-[1200px]:px-3">
                    Type
                  </th>
                  <th scope="col" className="w-[29%] px-2 py-3 min-[1200px]:px-3">
                    Notification
                  </th>
                  <th scope="col" className="w-[15%] px-2 py-3 min-[1200px]:px-3">
                    Date &amp; Time
                  </th>
                  <th scope="col" className="w-[11%] px-2 py-3 text-center min-[1200px]:px-3">
                    Status
                  </th>
                  <th scope="col" className="w-[29%] px-2 py-3 min-[1200px]:px-3">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pageNotifications.map((notification) => (
                  <tr
                    key={notification._id}
                    className={
                      notification.isRead ? "bg-white" : "bg-gold-50/70"
                    }
                  >
                    <td className="px-2 py-2.5 text-stone-700 min-[1200px]:px-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <CalendarDays
                          size={16}
                          className={`shrink-0 text-maroon-800 ${faculty ? "hidden min-[1200px]:block" : ""}`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 break-words">
                          {typeLabel(notification)}
                        </span>
                      </span>
                    </td>
                    <td className="min-w-0 px-2 py-2.5 min-[1200px]:px-3">
                      <div className="flex min-w-0 items-start gap-2">
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.isRead ? "bg-stone-300" : "bg-gold-deep"}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p
                            className={`min-w-0 break-words leading-5 text-ink ${notification.isRead ? "font-medium" : "font-semibold"}`}
                          >
                            {notification.title || "SOCConsult Notification"}
                          </p>
                          <NotificationMessage notification={notification} />
                        </div>
                      </div>
                    </td>
                    <td className="break-words px-2 py-2.5 leading-5 text-stone-600 min-[1200px]:px-3">
                      {date(notification.createdAt)}
                    </td>
                    <td className="px-2 py-2.5 text-center min-[1200px]:px-3">
                      <StatusBadge
                        status={notification.isRead ? "Read" : "Unread"}
                        compact
                      />
                    </td>
                    <td className="px-2 py-2.5 pr-3 min-[1200px]:px-3 min-[1200px]:pr-4">
                      <div className="flex min-w-0 flex-nowrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => open(notification)}
                          aria-label={`View ${notification.title || "notification"}`}
                          className={faculty ? "btn-action-sm gap-1 px-1.5 min-[1200px]:px-2" : "btn-action-sm gap-1.5"}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span className={faculty ? "hidden min-[1100px]:inline" : ""}>View</span>
                        </button>
                        {!notification.isRead && (
                          <button
                            type="button"
                            onClick={() => read(notification._id)}
                            aria-label={`Mark ${notification.title || "notification"} as read`}
                            className={faculty ? "btn-action-sm gap-1 px-1.5 min-[1200px]:px-2" : "btn-action-sm gap-1.5"}
                          >
                            <MailOpen size={14} aria-hidden="true" />
                            <span className={faculty ? "hidden min-[1100px]:inline" : ""}>Mark Read</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => confirmDelete(notification)}
                          aria-label={`Delete ${notification.title || "notification"}`}
                          className={faculty ? "btn-danger-action-sm gap-1 px-1.5 min-[1200px]:px-2" : "btn-danger-action-sm gap-1.5"}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          <span className={faculty ? "hidden min-[1100px]:inline" : ""}>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`${faculty ? "grid md:hidden" : "student-notifications-cards grid"} min-w-0 gap-2.5 bg-cream/60 p-2 sm:p-3`}>
            {pageNotifications.map((notification) => {
              const dateParts = notificationDateParts(notification.createdAt);
              const isExpanded = expandedNotificationId === notification._id;
              const detailsId = `student-notification-details-${notification._id}`;
              return faculty ? (
                <FacultyNotificationCard
                  key={notification._id}
                  notification={notification}
                  isExpanded={isExpanded}
                  detailsId={detailsId}
                  date={date}
                  typeLabel={typeLabel}
                  onToggle={() =>
                    setExpandedNotificationId((currentId) =>
                      currentId === notification._id ? null : notification._id,
                    )
                  }
                  onOpen={() => open(notification)}
                  onRead={() => read(notification._id)}
                  onDelete={() => confirmDelete(notification)}
                />
              ) : (
                <article
                  key={notification._id}
                  className={`min-w-0 overflow-hidden rounded-[10px] border transition-colors duration-200 ${notification.isRead ? "border-line bg-white" : "border-gold-200 bg-gold-50/60"}`}
                >
                  <div className="grid min-h-[92px] min-w-0 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
                    <div className="grid h-[4.5rem] w-[3.25rem] shrink-0 place-content-center rounded-md border border-line bg-cream text-center text-maroon-800">
                      <span className="text-xs font-semibold uppercase leading-3">
                        {dateParts.month}
                      </span>
                      <span className="mt-0.5 font-display text-xl font-semibold leading-6 tracking-[-0.03em]">
                        {dateParts.day}
                      </span>
                      <span className="mt-0.5 text-xs font-medium leading-3 text-stone-500">
                        {dateParts.year}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-start gap-2">
                        <span
                          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${notification.isRead ? "bg-stone-300" : "bg-gold-deep"}`}
                          aria-hidden="true"
                        />
                        <p
                          className={`min-w-0 break-words text-sm leading-5 text-ink ${notification.isRead ? "font-medium" : "font-semibold"}`}
                        >
                          {notification.title || "SOCConsult Notification"}
                        </p>
                      </div>
                      <NotificationMessage notification={notification} className="line-clamp-3" />
                      <p className="mt-1 break-words text-xs leading-4 text-stone-500">
                        <span className="font-semibold text-maroon-800">
                          {typeLabel(notification)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        {date(notification.createdAt)}
                      </p>
                      <div className="mt-1.5">
                        <StatusBadge
                          status={notification.isRead ? "Read" : "Unread"}
                          compact
                        />
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center self-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNotificationId((currentId) =>
                            currentId === notification._id
                              ? null
                              : notification._id,
                          )
                        }
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        aria-label={`${isExpanded ? "Collapse" : "Expand"} notification actions for ${notification.title || "SOCConsult Notification"}`}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-maroon-800 transition hover:bg-maroon-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon-300"
                      >
                        {isExpanded ? (
                          <ChevronUp size={18} aria-hidden="true" />
                        ) : (
                          <ChevronRight size={18} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div
                      id={detailsId}
                      className="mx-3 mb-3 min-w-0 rounded-md border border-line bg-white p-3 sm:mx-4 sm:mb-4 sm:p-4"
                    >
                      <dl className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-3 min-[360px]:grid-cols-2">
                        <div className="min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                            Date
                          </dt>
                          <dd className="mt-1 break-words text-sm leading-5 text-ink">
                            {date(notification.createdAt)}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                            Read status
                          </dt>
                          <dd className="mt-1 text-sm leading-5 text-ink">
                            {notification.isRead ? "Read" : "Unread"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                            Type
                          </dt>
                          <dd className="mt-1 break-words text-sm leading-5 text-ink">
                            {typeLabel(notification)}
                          </dd>
                        </div>
                        <div className="min-w-0 min-[360px]:col-span-2">
                          <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                            Message
                          </dt>
                          <dd className="mt-1 break-words text-sm leading-5 text-ink">
                            {formatPersonNameInNotification(notification.message) || notification.title || "A SOCConsult activity was updated."}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-4 grid min-w-0 grid-cols-2 gap-2 min-[360px]:grid-cols-3">
                        <button
                          type="button"
                          onClick={() => open(notification)}
                          className="btn-action min-h-11 min-w-0 gap-1.5 px-2 text-xs"
                        >
                          <Eye size={14} aria-hidden="true" /> View
                        </button>
                        {!notification.isRead && (
                          <button
                            type="button"
                            onClick={() => read(notification._id)}
                            className="btn-action min-h-11 min-w-0 gap-1.5 px-2 text-xs"
                          >
                            <MailOpen size={14} aria-hidden="true" /> Mark as Read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => confirmDelete(notification)}
                          className="btn-danger-action min-h-11 min-w-0 gap-1.5 px-2 text-xs"
                        >
                          <Trash2 size={14} aria-hidden="true" /> Delete
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <Pagination
            currentPage={safePage}
            totalItems={pagination.total}
            onPageChange={changePage}
            itemLabel="notifications"
            itemsPerPage={ITEMS_PER_PAGE}
          />
        </div>
      )}

      {selected && (
        <NotificationDetailsModal
          notification={selected}
          date={date}
          typeLabel={typeLabel}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function NotificationMessage({ notification, className = "line-clamp-4" }) {
  const message = formatPersonNameInNotification(notification.message);
  return message ? (
    <p className={`mt-1 min-w-0 break-words text-sm font-normal leading-5 text-stone-600 ${className}`}>{message}</p>
  ) : null;
}

function FacultyNotificationCard({
  notification,
  isExpanded,
  detailsId,
  date,
  typeLabel,
  onToggle,
  onOpen,
  onRead,
  onDelete,
}) {
  const { actionBusy } = useContext(NotificationPageContext);
  const title = notification.title || "SOCConsult Notification";
  return (
    <article
      className={`min-w-0 overflow-hidden rounded-xl border shadow-sm ${notification.isRead ? "border-line bg-white" : "border-gold-200 bg-gold-50/60"}`}
    >
      <div className="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-2.5 p-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-maroon-50 text-maroon-700">
          <CalendarDays size={15} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="break-words text-sm font-bold text-maroon-800">
            {typeLabel(notification)}
          </p>
          <div className="mt-1 flex min-w-0 items-start gap-1.5">
            <span
              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${notification.isRead ? "bg-stone-300" : "bg-gold-deep"}`}
              aria-hidden="true"
            />
            <p className={`min-w-0 break-words text-sm leading-5 text-ink ${notification.isRead ? "font-semibold" : "font-bold"}`}>
              {title}
            </p>
          </div>
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <p className="break-words text-xs leading-4 text-stone-500">
              {date(notification.createdAt)}
            </p>
            <StatusBadge
              status={notification.isRead ? "Read" : "Unread"}
              compact
            />
          </div>
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={detailsId}
          aria-label={`${isExpanded ? "Collapse" : "Expand"} notification details for ${title}`}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-maroon-800 transition hover:bg-maroon-50 focus-visible:ring-2 focus-visible:ring-maroon-300"
        >
          {isExpanded ? (
            <ChevronUp size={17} aria-hidden="true" />
          ) : (
            <ChevronRight size={17} aria-hidden="true" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div id={detailsId} className="border-t border-line bg-white/90 p-3">
          <dl className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-3">
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Type</dt>
              <dd className="mt-1 break-words text-sm text-ink">{typeLabel(notification)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Date &amp; Time</dt>
              <dd className="mt-1 break-words text-sm text-ink">{date(notification.createdAt)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Status</dt>
              <dd className="mt-1 text-sm text-ink">{notification.isRead ? "Read" : "Unread"}</dd>
            </div>
            <div className="col-span-2 min-w-0">
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Message</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-5 text-ink">
                {formatPersonNameInNotification(notification.message) ||
                  "A SOCConsult activity was updated."}
              </dd>
            </div>
          </dl>
          <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 min-[360px]:grid-cols-3">
            <button type="button" onClick={onOpen} className="btn-action-sm h-9 min-w-0 gap-1 px-2">
              <Eye size={14} aria-hidden="true" /> View
            </button>
            {!notification.isRead && (
              <button type="button" disabled={actionBusy} onClick={onRead} className="btn-action-sm h-9 min-w-0 gap-1 px-2">
                <MailOpen size={14} aria-hidden="true" /> Mark Read
              </button>
            )}
            <button type="button" disabled={actionBusy} onClick={onDelete} className="btn-danger-action-sm h-9 min-w-0 gap-1 px-2">
              <Trash2 size={14} aria-hidden="true" /> Delete
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function StudentNotificationActions({
  notifications,
  unreadCount,
  onReadAll,
  onUnreadAll,
  markingUnread,
  onClear,
  faculty = false,
}) {
  const { actionBusy, pagination } = useContext(NotificationPageContext);
  if (nothingToManage(pagination, notifications, unreadCount)) return null;
  const hasRead = hasAnyRead(pagination, notifications);
  const actions = [
    {
      label: markingUnread ? "Marking Unread..." : "Mark All as Unread",
      icon: Mail,
      onClick: onUnreadAll,
      disabled: actionBusy || !hasRead || markingUnread,
      danger: false,
    },
    {
      label: "Mark All as Read",
      icon: CheckCircle2,
      onClick: onReadAll,
      disabled: actionBusy || unreadCount === 0,
      danger: false,
    },
    {
      label: "Clear Read",
      icon: MailOpen,
      onClick: () => onClear("read"),
      disabled: actionBusy || !hasRead,
      danger: true,
    },
    {
      label: "Clear All",
      icon: Trash2,
      onClick: () => onClear("all"),
      disabled: actionBusy,
      danger: true,
    },
  ];

  return (
    <div className={faculty ? "grid w-full min-w-0 grid-cols-2 gap-2 rounded-[10px] border border-line bg-white p-2 md:flex md:w-auto md:flex-wrap md:justify-end md:border-0 md:bg-transparent md:p-0" : "student-notifications-actions grid w-full min-w-0 grid-cols-2 gap-2 rounded-[10px] border border-line bg-white p-2.5 md:border-0 md:bg-transparent md:p-0"}>
      {actions.map(({ label, icon: Icon, onClick, disabled, danger }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          disabled={actionBusy || disabled}
          className={faculty ? `${danger ? "btn-danger-action" : "btn-action"} min-h-11 w-full min-w-0 justify-center gap-1 whitespace-normal px-1.5 text-xs leading-4 md:min-h-10 md:w-auto md:whitespace-nowrap md:px-2.5` : `${danger ? "btn-danger-action" : "btn-action"} min-h-11 w-full min-w-0 justify-center gap-1.5 whitespace-normal px-1.5 text-xs leading-4 min-[360px]:px-2 md:min-h-10 md:justify-start md:whitespace-nowrap md:px-3 md:text-sm`}
        >
          <Icon size={15} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

function CompactNotifications({
  notifications,
  unreadCount,
  loading,
  error,
  filter,
  setFilter,
  currentPage,
  setCurrentPage,
  selected,
  setSelected,
  read,
  readAll,
  unreadAll,
  markingUnread,
  confirmDelete,
  confirmClear,
  dean,
}) {
  const { pagination, category, actionBusy } = useContext(NotificationPageContext);
  const shown = notifications;
  const totalPages = Math.max(1, pagination.totalPages);
  const safePage = Math.min(currentPage, totalPages);
  const pageNotifications = notifications;
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, setCurrentPage, totalPages]);
  const open = async (notification) => {
    setSelected(notification);
    if (!notification.isRead) await read(notification._id);
  };
  const date = (value) => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? "Date unavailable"
      : formatManilaDisplay(parsed, {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }, "timestamp");
  };
  const typeLabel = (notification) =>
    notification.type
      ? notification.category || notification.type.charAt(0).toUpperCase() + notification.type.slice(1)
      : "Update";

  if (dean)
    return (
      <DeanNotificationsContent
        notifications={notifications}
        unreadCount={unreadCount}
        loading={loading}
        error={error}
        filter={filter}
        setFilter={setFilter}
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        pageNotifications={pageNotifications}
        shown={shown}
        safePage={safePage}
        open={open}
        read={read}
        readAll={readAll}
        unreadAll={unreadAll}
        markingUnread={markingUnread}
        confirmDelete={confirmDelete}
        confirmClear={confirmClear}
        selected={selected}
        setSelected={setSelected}
        date={date}
        typeLabel={typeLabel}
      />
    );

  return (
    <div
      className={`${dean ? "w-full min-w-0 max-w-full space-y-5" : "w-full min-w-0 max-w-full space-y-6"}`}
    >
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="mt-2 text-sm text-stone-600">
            Stay updated with your consultation activities.
          </p>
        </div>
        <NotificationActions
          notifications={notifications}
          unreadCount={unreadCount}
          onReadAll={readAll}
          onUnreadAll={unreadAll}
          markingUnread={markingUnread}
          onClear={confirmClear}
          compact
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {["All", "Unread", "Read"].map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              setFilter(name);
              setCurrentPage(1);
            }}
            className={`min-h-11 rounded-md border px-3 text-sm font-semibold md:min-h-9 ${filter === name ? "border-maroon-800 bg-maroon-800 text-white" : "border-line bg-white text-stone-700 hover:border-maroon-200 hover:text-maroon-800"}`}
          >
            {name}
          </button>
        ))}
        <CategoryFilter setCurrentPage={setCurrentPage} />
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading ? (
        <Loading message="Loading notifications..." />
      ) : shown.length === 0 ? (
        <NotificationEmptyState filter={filter} />
      ) : (
        <>
          <ResponsiveTable label="Notifications" className="responsive-table-shell responsive-table-scroll hidden md:block xl:overflow-visible"><table className="responsive-table min-w-[760px] text-xs xl:min-w-0 2xl:text-sm">
              <thead className="h-11 border-b border-line bg-cream text-xs uppercase tracking-[0.1em] text-stone-600">
                <tr>
                  <th scope="col" className="w-[12%] px-3 py-3">Type</th>
                  <th scope="col" className="w-[35%] px-3 py-3">Notification</th>
                  <th scope="col" className="w-[21%] px-3 py-3">Date &amp; Time</th>
                  <th scope="col" className="w-[10%] px-3 py-2 text-center">Status</th>
                  <th scope="col" className="w-[22%] px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pageNotifications.map((notification) => (
                  <tr
                    key={notification._id}
                    className={`align-middle ${notification.isRead ? "bg-white" : "bg-gold-50"}`}
                  >
                    <td className="px-3 py-2 font-semibold text-maroon-800">
                      {typeLabel(notification)}
                    </td>
                    <td className="min-w-0 px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {!notification.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-gold-deep" />
                        )}
                        <p
                          className={`truncate ${notification.isRead ? "font-medium" : "font-bold"}`}
                          title={notification.title}
                        >
                          {notification.title || "SOCConsult Notification"}
                        </p>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-stone-600">
                      {date(notification.createdAt)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center">
                        <StatusBadge
                          status={notification.isRead ? "Read" : "Unread"}
                          compact
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="table-action-group flex-nowrap whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => open(notification)}
                          className="btn-action-sm"
                        >
                          View
                        </button>
                        {!notification.isRead && (
                          <button
                            type="button"
                            onClick={() => read(notification._id)}
                            className="btn-action-sm"
                          >
                            Mark Read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => confirmDelete(notification)}
                          className="btn-danger-action-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></ResponsiveTable>
          <div className="grid gap-3 md:hidden">
            {pageNotifications.map((notification) => (
              <article
                key={notification._id}
                className={`min-w-0 rounded-[10px] border p-4 ${notification.isRead ? "border-line bg-white" : "border-gold-200 bg-gold-50"}`}
              >
                <div className="flex items-start gap-2">
                  {!notification.isRead && (
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gold-deep" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`break-words ${notification.isRead ? "font-semibold" : "font-bold"}`}
                    >
                      {notification.title || "SOCConsult Notification"}
                    </p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-gold-700">
                      {typeLabel(notification)} ·{" "}
                      {notification.isRead ? "Read" : "Unread"}
                    </p>
                    <p className="mt-2 text-xs text-stone-500">
                      {date(notification.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => open(notification)}
                    className="btn-action-sm"
                  >
                    View
                  </button>
                  {!notification.isRead && (
                    <button
                      type="button"
                      onClick={() => read(notification._id)}
                      className="btn-action-sm"
                    >
                      Mark Read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => confirmDelete(notification)}
                    className="btn-danger-action-sm"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="overflow-hidden rounded-b-[10px] border border-t-0 border-line">
            <Pagination
              currentPage={safePage}
              totalItems={pagination.total}
              onPageChange={setCurrentPage}
              itemLabel="notifications"
              itemsPerPage={ITEMS_PER_PAGE}
            />
          </div>
        </>
      )}
      {selected && (
        <NotificationDetailsModal
          notification={selected}
          date={date}
          typeLabel={typeLabel}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function DeanNotificationsContent({
  notifications,
  unreadCount,
  loading,
  error,
  filter,
  setFilter,
  currentPage,
  setCurrentPage,
  pageNotifications,
  shown,
  safePage,
  open,
  read,
  readAll,
  unreadAll,
  markingUnread,
  confirmDelete,
  confirmClear,
  selected,
  setSelected,
  date,
  typeLabel,
}) {
  const { pagination, category, actionBusy } = useContext(NotificationPageContext);
  const [expandedNotificationId, setExpandedNotificationId] = useState(null);

  useEffect(() => {
    setExpandedNotificationId(null);
  }, [filter, safePage]);

  useEffect(() => {
    if (
      expandedNotificationId &&
      !pageNotifications.some(
        (notification) => notification._id === expandedNotificationId,
      )
    )
      setExpandedNotificationId(null);
  }, [expandedNotificationId, pageNotifications]);

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 pb-20 md:pb-16">
      <header className="min-w-0">
        <p className="eyebrow">Dean · Notifications</p>
        <h1 className="page-title mt-2">
          Notifications
        </h1>
        <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">
          Stay updated with your consultation activities.
        </p>
      </header>

      <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="order-2 flex min-w-0 flex-wrap gap-2 md:order-1">
          {["All", "Unread", "Read"].map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                setFilter(name);
                setCurrentPage(1);
              }}
              aria-pressed={filter === name}
              className={`min-h-11 rounded-md border px-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-maroon-200 md:min-h-9 ${filter === name ? "border-maroon-800 bg-maroon-800 text-white" : "border-line bg-white text-stone-700 hover:border-maroon-200 hover:text-maroon-800"}`}
            >
              {name}
            </button>
          ))}
          <CategoryFilter setCurrentPage={setCurrentPage} />
        </div>
        <div className="order-1 w-full min-w-0 md:order-2 md:w-auto">
          <DeanNotificationActions
            notifications={notifications}
            unreadCount={unreadCount}
            onReadAll={readAll}
            onUnreadAll={unreadAll}
            markingUnread={markingUnread}
            onClear={confirmClear}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading ? (
        <Loading message="Loading notifications..." />
      ) : shown.length === 0 ? (
        <EmptyState
          title={filter !== "All" || category ? "No notifications match these filters." : "No notifications yet."}
          text="Consultation updates will appear here."
        />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="grid min-w-0 gap-2 bg-cream/60 p-2 sm:p-3">
            {pageNotifications.map((notification) => (
              <DeanNotificationRow
                key={notification._id}
                notification={notification}
                expanded={expandedNotificationId === notification._id}
                onToggle={() =>
                  setExpandedNotificationId((current) =>
                    current === notification._id ? null : notification._id,
                  )
                }
                onOpen={() => open(notification)}
                onRead={() => read(notification._id)}
                onDelete={() => confirmDelete(notification)}
                date={date}
                typeLabel={typeLabel}
              />
            ))}
          </div>
          <Pagination
            currentPage={safePage}
            totalItems={pagination.total}
            onPageChange={(page) => {
              setExpandedNotificationId(null);
              setCurrentPage(page);
            }}
            itemLabel="notifications"
            itemsPerPage={ITEMS_PER_PAGE}
          />
        </div>
      )}

      {selected && (
        <NotificationDetailsModal
          notification={selected}
          date={date}
          typeLabel={typeLabel}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function DeanNotificationRow({
  notification,
  expanded,
  onToggle,
  onOpen,
  onRead,
  onDelete,
  date,
  typeLabel,
}) {
  const { actionBusy } = useContext(NotificationPageContext);
  const title = notification.title || "SOCConsult Notification";
  const detailsId = `dean-notification-details-${notification._id}`;
  const status = notification.isRead ? "Read" : "Unread";
  return (
    <article
      className={`min-w-0 overflow-hidden rounded-[10px] border ${notification.isRead ? "border-line bg-white" : "border-gold-200 bg-gold-50/50"}`}
    >
      <div className="grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-2.5 p-3 md:grid-cols-[2.25rem_minmax(6rem,0.7fr)_minmax(0,1.4fr)_minmax(7rem,0.7fr)_auto_2.25rem] md:items-center md:gap-2 lg:gap-3 lg:px-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-maroon-50 text-maroon-700">
          <UserRound size={16} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="break-words text-sm font-display font-semibold tracking-[-0.02em] text-ink">
            {typeLabel(notification)}
          </p>
          <div className="mt-1 flex min-w-0 items-start gap-1.5 md:hidden">
            {!notification.isRead && (
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-deep" />
            )}
            <p className="min-w-0 break-words text-sm font-semibold leading-5 text-ink">
              {title}
            </p>
          </div>
          <p className="mt-1 break-words text-xs leading-4 text-stone-500 md:hidden">
            {date(notification.createdAt)}
          </p>
          <div className="mt-1 md:hidden">
            <StatusBadge status={status} compact />
          </div>
        </div>
        <div className="hidden min-w-0 items-start gap-1.5 md:flex">
          {!notification.isRead && (
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-deep" />
          )}
          <p className="min-w-0 break-words text-sm font-semibold leading-5 text-ink">
            {title}
          </p>
        </div>
        <p className="hidden min-w-0 break-words text-xs leading-4 text-stone-500 md:block">
          {date(notification.createdAt)}
        </p>
        <span className="hidden md:block">
          <StatusBadge status={status} compact />
        </span>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={`${expanded ? "Collapse" : "Expand"} notification details for ${title}`}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-maroon-800 transition hover:bg-maroon-50 focus-visible:ring-2 focus-visible:ring-maroon-300 md:h-9 md:w-9"
        >
          {expanded ? (
            <ChevronUp size={18} aria-hidden="true" />
          ) : (
            <ChevronRight size={18} aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div id={detailsId} className="border-t border-line bg-white p-3.5 lg:px-4">
          <dl className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
            <NotificationDetail label="Date & Time" value={date(notification.createdAt)} />
            <NotificationDetail label="Status" value={status} />
            <NotificationDetail label="Type" value={typeLabel(notification)} />
            <NotificationDetail label="Notification" value={title} />
            {notification.message && (
              <NotificationDetail
                label="Message"
                value={formatPersonNameInNotification(notification.message)}
                className="col-span-2 md:col-span-4"
              />
            )}
          </dl>
          <div className="mt-4 grid min-w-0 grid-cols-2 gap-2 min-[360px]:grid-cols-3 md:flex md:justify-end">
            <button type="button" onClick={onOpen} className="btn-action h-10 w-full gap-1.5 px-3 md:w-auto">
              <Eye size={14} aria-hidden="true" /> View
            </button>
            {!notification.isRead && (
              <button type="button" disabled={actionBusy} onClick={onRead} className="btn-action h-10 w-full gap-1.5 px-3 md:w-auto">
                <MailOpen size={14} aria-hidden="true" /> Mark as Read
              </button>
            )}
            <button type="button" disabled={actionBusy} onClick={onDelete} className="btn-danger-action h-10 w-full gap-1.5 px-3 md:w-auto">
              <Trash2 size={14} aria-hidden="true" /> Delete
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function NotificationDetail({ label, value, className = "" }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-5 text-ink">
        {value || "Not available"}
      </dd>
    </div>
  );
}

function DeanNotificationActions({
  notifications,
  unreadCount,
  onReadAll,
  onUnreadAll,
  markingUnread,
  onClear,
}) {
  const { actionBusy, pagination } = useContext(NotificationPageContext);
  if (nothingToManage(pagination, notifications, unreadCount)) return null;
  const hasRead = hasAnyRead(pagination, notifications);
  const actions = [
    {
      label: markingUnread ? "Marking Unread..." : "Mark All as Unread",
      icon: Mail,
      onClick: onUnreadAll,
      disabled: actionBusy || !hasRead || markingUnread,
    },
    {
      label: "Mark All as Read",
      icon: CheckCircle2,
      onClick: onReadAll,
      disabled: actionBusy || unreadCount === 0,
    },
    {
      label: "Clear Read",
      icon: MailOpen,
      onClick: () => onClear("read"),
      disabled: actionBusy || !hasRead,
    },
    {
      label: "Clear All",
      icon: Trash2,
      onClick: () => onClear("all"),
      danger: true,
    },
  ];
  return (
    <div className="grid w-full min-w-0 grid-cols-2 gap-2 md:flex md:w-auto md:flex-wrap md:justify-end">
      {actions.map(({ label, icon: Icon, onClick, disabled, danger }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          disabled={actionBusy || disabled}
          className={`${danger ? "btn-danger-action" : "btn-action"} h-10 w-full min-w-0 gap-1.5 px-2 text-xs disabled:cursor-not-allowed disabled:opacity-50 sm:text-xs md:w-auto md:px-3`}
        >
          <Icon size={14} aria-hidden="true" /> {label}
        </button>
      ))}
    </div>
  );
}

function NotificationActions({
  notifications,
  unreadCount,
  onReadAll,
  onUnreadAll,
  markingUnread,
  onClear,
  compact = false,
}) {
  const { actionBusy, pagination } = useContext(NotificationPageContext);
  if (nothingToManage(pagination, notifications, unreadCount)) return null;
  const hasRead = hasAnyRead(pagination, notifications);
  return (
    <div className="grid w-full grid-cols-1 gap-2 min-[430px]:grid-cols-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-end">
      <button
        type="button"
        onClick={onUnreadAll}
        disabled={actionBusy || !hasRead || markingUnread}
        className={`${compact ? "btn-action" : "btn-secondary"} w-full disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto`}
      >
        {markingUnread ? "Marking Unread..." : "Mark All as Unread"}
      </button>
      {unreadCount > 0 && (
        <button
          type="button"
          disabled={actionBusy} onClick={onReadAll}
          className={`${compact ? "btn-action" : "btn-secondary"} w-full sm:w-auto`}
        >
          Mark All as Read
        </button>
      )}
      {hasRead && (
        <button
          type="button"
          disabled={actionBusy} onClick={() => onClear("read")}
          className={`${compact ? "btn-action" : "btn-secondary"} w-full sm:w-auto`}
        >
          Clear Read
        </button>
      )}
      <button
        type="button"
        disabled={actionBusy} onClick={() => onClear("all")}
        className={`${compact ? "btn-danger-action" : "btn-danger-action"} w-full gap-2 sm:w-auto`}
      >
        <Trash2 size={16} aria-hidden="true" />
        Clear All
      </button>
    </div>
  );
}

function DeleteConfirmationModal({ action, loading, onCancel, onConfirm }) {
  const isDelete = action === "delete";
  const isRead = action === "read";
  const title = isDelete
    ? "Delete Notification?"
    : isRead
      ? "Clear Read Notifications?"
      : "Clear All Notifications?";
  const message = isDelete
    ? "Are you sure you want to delete this notification?"
    : isRead
      ? "This will permanently remove all of your read notifications."
      : "This will permanently remove all of your notifications.";
  const confirmLabel = isDelete
    ? "Delete"
    : isRead
      ? "Clear Read"
      : "Clear All";

  return (
    <ConfirmDialog
      open
      title={title}
      message={message}
      supportingText="This action cannot be undone."
      confirmLabel={confirmLabel}
      loadingLabel={isDelete ? "Deleting..." : "Clearing..."}
      loading={loading}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

function NotificationEmptyState({ filter = "All" }) {
  const { category } = useContext(NotificationPageContext);
  return (
    <>
      <ResponsiveTable label="Notifications" className="hidden max-w-full overflow-x-auto rounded-[10px] border border-line bg-white md:block"><table className="w-full min-w-[800px] table-fixed text-left text-sm">
          <thead className="border-b border-line bg-cream text-xs uppercase tracking-[0.1em] text-stone-600">
            <tr>
              <th scope="col" className="w-[14%] px-4 py-3">Type</th>
              <th scope="col" className="w-[34%] px-4 py-3">Notification</th>
              <th scope="col" className="w-[22%] px-4 py-3">Date &amp; Time</th>
              <th scope="col" className="w-[12%] px-4 py-3">Status</th>
              <th scope="col" className="w-[18%] px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-white">
              <td
                colSpan={5}
                className="px-4 py-10 text-center text-sm text-stone-500"
              >
                {filter !== "All" || category ? "No notifications match these filters." : "No notifications yet."}
              </td>
            </tr>
          </tbody>
        </table></ResponsiveTable>
      <div className="md:hidden">
        <EmptyState
          title={filter !== "All" || category ? "No notifications match these filters." : "No notifications yet."}
          text="Consultation updates will appear here."
        />
      </div>
    </>
  );
}

function NotificationDetailsModal({ notification, date, typeLabel, onClose }) {
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, { onClose });
  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex h-[100dvh] w-full min-w-0 items-center justify-center bg-ink/55 p-3 sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        ref={dialogRef} tabIndex={-1}
        aria-labelledby="notification-details-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="max-h-[calc(100dvh-1.5rem)] w-full max-w-xl overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]"
      >
        <div aria-hidden="true" className="pixel-divider" />
        <header className="flex items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-6">
          <h2
            id="notification-details-title"
            className="pt-2 font-display text-xl font-semibold tracking-[-0.03em] text-ink"
          >
            Notification Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification details"
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink"
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="space-y-5 px-4 py-5 sm:px-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                Type
              </dt>
              <dd className="mt-1 text-sm text-ink">
                {typeLabel(notification)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                Title
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {notification.title || "SOCConsult Notification"}
              </dd>
            </div>
          </dl>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
              Full Message
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">
              {formatPersonNameInNotification(notification.message) ||
                "A SOCConsult activity was updated."}
            </p>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                Date &amp; Time
              </dt>
              <dd className="mt-1 text-sm text-ink">
                {date(notification.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                Status
              </dt>
              <dd className="mt-1 text-sm text-ink">{notification.isRead ? "Read" : "Unread"}</dd>
            </div>
          </dl>
        </div>
        <footer className="flex flex-col-reverse gap-3 border-t border-line bg-cream px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary w-full sm:w-auto"
          >
            Close
          </button>
          {(facultyNotificationDestination(notification) || notification.actionUrl) && (
            <a
              href={facultyNotificationDestination(notification) || notification.actionUrl}
              className="btn-primary w-full text-center sm:w-auto"
            >
              View details
            </a>
          )}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
