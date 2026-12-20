"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

function formatGroupedDigits(password: string): string {
  if (password.length === 8) {
    return `${password.slice(0, 4)} ${password.slice(4)}`;
  }
  return password;
}

export function TemporaryPasswordPanel({
  employeeName,
  employeeEmail,
  temporaryPassword,
  onCopy,
  onClose,
}: {
  employeeName: string;
  employeeEmail: string;
  temporaryPassword: string;
  onCopy?: () => void;
  onClose: () => void;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "fallback">(
    "idle",
  );
  const digitsRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function selectDigitsForManualCopy() {
    if (!digitsRef.current || typeof window === "undefined") return;
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(digitsRef.current);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  async function handleCopy() {
    onCopy?.();
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(temporaryPassword);
        setCopyState("copied");
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopyState("idle");
        }, 2000);
        return;
      } catch {
        // fall through to manual selection
      }
    }

    selectDigitsForManualCopy();
    setCopyState("fallback");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {employeeName}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {employeeEmail}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-muted/60 p-4">
        <p className="text-xs font-medium text-muted-foreground">
          Temporary password
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span
            ref={digitsRef}
            className="select-all font-mono text-2xl font-bold tracking-widest text-foreground sm:text-3xl"
          >
            {formatGroupedDigits(temporaryPassword)}
          </span>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleCopy()}
            aria-label="Copy temporary password"
            className="min-h-11 shrink-0 gap-1.5 px-3"
          >
            {copyState === "copied" ? (
              <>
                <Check className="size-4 text-success" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-4" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </Button>
        </div>

        <p aria-live="polite" className="mt-2 min-h-4 text-xs font-medium">
          {copyState === "copied" ? (
            <span className="text-success">Copied to clipboard</span>
          ) : copyState === "fallback" ? (
            <span className="text-warning">Press Ctrl+C to copy</span>
          ) : null}
        </p>
      </div>

      <div className="flex justify-end pt-1">
        <Button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full sm:w-auto sm:min-w-28"
        >
          Close
        </Button>
      </div>
    </div>
  );
}

