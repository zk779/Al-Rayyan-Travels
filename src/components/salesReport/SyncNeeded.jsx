import { RefreshCw, AlertTriangle } from "lucide-react";
import { Button } from "../../../shadcn/components/ui/button";

// Shown on a refund (and on the sale it refunded, and its negative sale) whose original sale was changed
// afterwards. "Open" goes to Edit Refund, where "Sync now" brings the refund back in line.

const describe = (changes = []) =>
  changes
    .slice(0, 6)
    .map((c) => `${c.label}: ${c.from ?? "—"} → ${c.to ?? "—"}`)
    .join("\n");

export function SyncNeededBadge({ refundId, changes, onOpen, canOpen = true }) {
  return (
    <div
      className="mt-1 flex w-fit items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 py-0.5 pl-1.5 pr-0.5 text-[10px] font-semibold text-amber-800"
      title={`The original sale was changed after the refund:\n${describe(changes)}`}
      data-testid="sync-needed-badge"
    >
      <AlertTriangle className="h-3 w-3 text-amber-600" />
      Sync needed
      {canOpen && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(refundId);
          }}
          className="ml-0.5 rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-amber-700"
          data-testid="sync-needed-open"
        >
          Open
        </button>
      )}
    </div>
  );
}

export function SyncNeededBanner({ count, onShow }) {
  if (!count) return null;
  return (
    <div
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
      role="status"
      data-testid="sync-needed-banner"
    >
      <span className="flex items-center gap-2">
        <RefreshCw className="h-4 w-4 text-amber-600" />
        <span>
          <strong>{count}</strong> refund{count === 1 ? "" : "s"} need{count === 1 ? "s" : ""} a sync — the original sale was changed after
          {count === 1 ? " it was" : " they were"} refunded.
        </span>
      </span>
      {onShow && (
        <Button size="sm" variant="outline" className="h-7 border-amber-400 bg-white text-amber-800 hover:bg-amber-100" onClick={onShow}>
          Open first
        </Button>
      )}
    </div>
  );
}
