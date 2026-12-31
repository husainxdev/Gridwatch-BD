"use client";

import { useEffect } from "react";
import { LuTriangleAlert } from "react-icons/lu";

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Reusable DaisyUI-powered accessible confirmation modal for destructive or
 * high-impact Admin/User actions (replaces blocking window.confirm dialogs).
 */
export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal modal-open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gw-confirm-modal-title"
    >
      <div
        className="modal-box border shadow-xl"
        style={{
          backgroundColor: "var(--dialog)",
          borderColor: "var(--border-strong)",
          color: "var(--text)",
        }}
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="badge badge-lg mt-0.5 border-0 p-2"
            style={{
              backgroundColor: destructive
                ? "var(--off-bg)"
                : "var(--amber-surface)",
              color: destructive ? "var(--off-color)" : "var(--chart-amber)",
            }}
          >
            <LuTriangleAlert size={18} />
          </span>
          <div className="space-y-1.5">
            <h3 id="gw-confirm-modal-title" className="text-base font-bold">
              {title}
            </h3>
            <p
              className="text-sm leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {message}
            </p>
          </div>
        </div>

        <div className="modal-action mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm gw-touch-target"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn-sm gw-touch-target ${destructive ? "btn-error" : "btn-primary"}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
      <div
        className="modal-backdrop bg-black/50"
        aria-hidden="true"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />
    </div>
  );
}
