import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import type { ToastMessage } from "../../types";
import { cn } from "../../lib/utils";

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const STYLE_MAP = {
  success: {
    border: "border-emerald-500/30 bg-emerald-950/80",
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />,
  },
  error: {
    border: "border-rose-500/35 bg-rose-950/85",
    icon: <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />,
  },
  warning: {
    border: "border-amber-500/35 bg-amber-950/85",
    icon: <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />,
  },
  info: {
    border: "border-blue-500/35 bg-slate-900/90",
    icon: <Info className="h-5 w-5 text-blue-400 shrink-0" />,
  },
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
      {toasts.map((toast) => {
        const cfg = STYLE_MAP[toast.type];
        return (
          <div
            key={toast.id}
            role="status"
            className={cn(
              "flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-all",
              cfg.border
            )}
          >
            {cfg.icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-100">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-slate-200 transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
