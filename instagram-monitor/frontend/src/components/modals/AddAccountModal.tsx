import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Instagram, Loader2, Sparkles, X } from "lucide-react";
import { api, ApiError } from "../../services/api";
import { extractInstagramUsername } from "../../lib/utils";

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (username: string) => void;
}

export function AddAccountModal({
  isOpen,
  onClose,
  onSuccess,
}: AddAccountModalProps) {
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const parsed = input.trim()
    ? extractInstagramUsername(input)
    : { username: null, error: null };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = extractInstagramUsername(input);
    if (!check.username) {
      setError(check.error || "Please enter a valid Instagram profile URL or username.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await api.addAccount(check.username);
      setInput("");
      onSuccess(res.username);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(`@${check.username} is already in your monitored accounts list.`);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to add Instagram account. Check backend connection.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="glass-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-500/20">
              <Instagram className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                Add Instagram Account
              </h2>
              <p className="text-xs text-slate-400">
                Monitor public Reels &amp; engagement metrics
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="ig-profile-input"
              className="block text-xs font-medium uppercase tracking-wider text-slate-300"
            >
              Instagram Profile URL or Username
            </label>
            <input
              id="ig-profile-input"
              type="text"
              autoFocus
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://www.instagram.com/username/ or username"
              className="mt-2 w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 transition-all"
            />
            <p className="mt-1.5 text-xs text-slate-400">
              Example: <span className="text-slate-300">https://www.instagram.com/natgeo/</span> or{" "}
              <span className="text-slate-300">natgeo</span>
            </p>
          </div>

          {parsed.username && !parsed.error && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Extracted username:{" "}
                <strong className="font-semibold text-white">@{parsed.username}</strong>
              </span>
            </div>
          )}

          {input.trim() && parsed.error && !error && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{parsed.error}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-violet-500/25 bg-violet-950/25 p-3 text-xs text-slate-300">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
            <div>
              <span className="font-medium text-white block">
                Automatic background collection
              </span>
              <span className="mt-0.5 block text-slate-400 leading-relaxed">
                ReelRadar automatically queues collection as soon as the account is added. Private profiles require authorization and cannot be accessed.
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700/80 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !input.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Add Account
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
