import { ShieldAlert, X } from 'lucide-react';

export interface PendingConfirmation {
  actionLabel: string;
  targetAccount: string;
  targetTitle: string;
  affectedCount: number;
  details: string;
  confirmText?: string;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmActionModal({
  pending,
  busy,
  onCancel,
  onConfirm,
}: {
  pending: PendingConfirmation | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!pending) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 id="confirm-modal-title" className="text-base font-semibold text-white">
                Confirm Action
              </h2>
              <p className="text-xs text-slate-400">Human-in-the-loop safety check</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="mt-5 space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">Action</dt>
            <dd className="text-right font-medium text-white">{pending.actionLabel}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">Target Account</dt>
            <dd className="text-right font-medium text-sky-300">{pending.targetAccount}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">Target</dt>
            <dd className="truncate text-right font-medium text-white">{pending.targetTitle}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-400">Affected Items</dt>
            <dd className="text-right font-medium text-amber-300">{pending.affectedCount}</dd>
          </div>
        </dl>

        <p className="mt-3 text-xs leading-relaxed text-slate-300">{pending.details}</p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="cursor-pointer rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {busy ? 'Applying...' : pending.confirmText || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
