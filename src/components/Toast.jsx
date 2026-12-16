import { createContext, useCallback, useContext, useRef, useState } from "react";
import { copyToClipboard } from "../lib/browser.js";

const ToastContext = createContext(() => {});

/**
 * Provides a notify(message, level) function and renders the toast.
 * @param {{ children: React.ReactNode }} props
 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(0);
  const notify = useCallback((message, level = "success") => {
    setToast({ message, level, id: Date.now() });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 1800);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      {toast && (
        <div key={toast.id} className={`toast toast-${toast.level}`} role="status">
          {toast.message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

/**
 * Returns the notify(message, level) function.
 * @returns {(message: string, level?: "success" | "error") => void}
 */
export function useNotify() {
  return useContext(ToastContext);
}

/**
 * Returns a function that copies text and shows a toast with the result.
 * @returns {(text: string, label?: string) => Promise<void>}
 */
export function useCopy() {
  const notify = useNotify();
  return useCallback(
    async (text, label) => {
      const ok = await copyToClipboard(text);
      if (ok) notify(`Copied: ${label ?? (text.length > 60 ? text.slice(0, 59) + "..." : text)}`);
      else notify("Copy failed: your browser blocked clipboard access", "error");
    },
    [notify]
  );
}

/**
 * Text that copies a value to the clipboard when clicked.
 * @param {{ value: string, className?: string, title?: string, children?: React.ReactNode }} props
 */
export function Copy({ value, className = "", title, children }) {
  const copy = useCopy();
  if (!value) return children ?? null;
  return (
    <button
      type="button"
      className={`copy ${className}`}
      title={title ?? `Click to copy: ${value}`}
      onClick={(e) => {
        e.stopPropagation();
        copy(value);
      }}
    >
      {children ?? value}
    </button>
  );
}
