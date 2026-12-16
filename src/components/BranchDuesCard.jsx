"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, RefreshCw } from "lucide-react";
import { Card, CardContent } from "../../shadcn/components/ui/card";
import { money } from "../utils/reportUtils";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

/** Reports page: what customers still owe on each branch's sales (all time, not tied to the filters). */
export default function BranchDuesCard() {
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/reports/branch-dues`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setRows(json.data || []);
      setTotal(json.meta?.total || 0);
    } catch (e) {
      setError(e.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const biggest = Math.max(...(rows || []).map((r) => r.totalDue), 1);

  return (
    <Card className="border-slate-200 shadow-sm" data-testid="branch-dues-card">
      <CardContent className="p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-gradient-to-br from-rose-500 to-rose-600 p-1">
              <Building2 className="h-3 w-3 text-white" />
            </span>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Balance due by branch</p>
            <span className="hidden text-[11px] text-slate-400 sm:inline">all time · unpaid &amp; partly paid sales</span>
          </div>
          <div className="flex items-center gap-2">
            {rows && (
              <span className="text-sm font-bold tabular-nums text-slate-900" data-testid="branch-dues-total">
                {money(total)}
              </span>
            )}
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Refresh balance due by branch"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {error ? (
          <p className="text-xs text-rose-600">{error}</p>
        ) : !rows ? (
          <div className="h-10 animate-pulse rounded-md bg-slate-100" />
        ) : rows.length === 0 ? (
          <p className="text-xs text-slate-400">No branches yet.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <li key={r.branchId || "none"} data-testid="branch-due-row">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-slate-700" title={r.name}>
                    {r.name}
                    {r.code ? <span className="ml-1 text-[11px] font-normal text-slate-400">{r.code}</span> : null}
                  </span>
                  <span className={`shrink-0 font-semibold tabular-nums ${r.totalDue > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                    {money(r.totalDue)}
                  </span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-rose-400" style={{ width: `${Math.round((r.totalDue / biggest) * 100)}%` }} />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {r.dueCount} unpaid sale{r.dueCount === 1 ? "" : "s"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
