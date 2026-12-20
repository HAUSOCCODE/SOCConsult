import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

const ToastContext = createContext(null);
const MAX_TOASTS = 5;
const durations = { success: 3500, info: 4000, warning: 4500, error: 5500 };
// White landing-style card; the type shows as a 3px left accent + icon color
// (warning = gold, info = maroon, success/error keep green/red meaning).
const styles = {
  success: {
    icon: CheckCircle2,
    card: "border-l-emerald-600",
    iconColor: "text-emerald-700",
  },
  error: {
    icon: XCircle,
    card: "border-l-red-700",
    iconColor: "text-red-700",
  },
  warning: {
    icon: AlertTriangle,
    card: "border-l-gold-deep",
    iconColor: "text-gold-700",
  },
  info: {
    icon: Info,
    card: "border-l-maroon-800",
    iconColor: "text-maroon-800",
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((current) =>
      current.map((toast) =>
        toast.id === id ? { ...toast, leaving: true } : toast,
      ),
    );
    window.setTimeout(
      () => setToasts((current) => current.filter((toast) => toast.id !== id)),
      220,
    );
  }, []);

  const show = useCallback(
    (type, message, options = {}) => {
      const cleanMessage = String(message || "").trim();
      if (!cleanMessage) return null;
      const createdId = ++nextId.current;
      setToasts((current) => {
        if (
          current.some(
            (toast) =>
              !toast.leaving &&
              toast.type === type &&
              toast.message === cleanMessage,
          )
        )
          return current;
        return [
          ...current.slice(-(MAX_TOASTS - 1)),
          { id: createdId, type, message: cleanMessage, leaving: false },
        ];
      });
      window.setTimeout(
        () => dismiss(createdId),
        options.duration ?? durations[type] ?? durations.info,
      );
      return createdId;
    },
    [dismiss],
  );

  const toast = useMemo(
    () => ({
      success: (message, options) => show("success", message, options),
      error: (message, options) => show("error", message, options),
      warning: (message, options) => show("warning", message, options),
      info: (message, options) => show("info", message, options),
      dismiss,
    }),
    [dismiss, show],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        className="pointer-events-none fixed right-4 top-20 z-[11000] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-3 sm:right-6 sm:top-24"
        aria-live="polite"
        aria-relevant="additions"
      >
        {toasts.map((item) => {
          const appearance = styles[item.type] || styles.info;
          const Icon = appearance.icon;
          return (
            <div
              key={item.id}
              role={item.type === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex min-w-0 items-start gap-3 rounded-[10px] border border-l-[3px] border-line bg-white p-4 text-ink shadow-[0_24px_60px_-30px_rgba(26,7,9,0.45)] ${appearance.card} ${item.leaving ? "toast-exit" : "toast-enter"}`}
            >
              <Icon
                size={20}
                aria-hidden="true"
                className={`mt-0.5 shrink-0 ${appearance.iconColor}`}
              />
              <p className="min-w-0 flex-1 break-words text-sm font-medium leading-5 text-ink">
                {item.message}
              </p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Close notification"
                className="-mr-1.5 -mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-maroon-300 max-md:h-11 max-md:w-11 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              >
                <X size={17} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider.");
  return context;
}
