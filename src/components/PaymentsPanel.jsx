"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactSelect from "react-select";
import {
  addDays,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
} from "date-fns";
import {
  ArrowDownUp,
  Banknote,
  Building2,
  CreditCard,
  Download,
  FilterX,
  Loader2,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "../../shadcn/components/ui/button";
import { Input } from "../../shadcn/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../shadcn/components/ui/select";
import { appToast } from "../../shadcn/components/ui/appToast";
import { cn } from "../../shadcn/lib/utils";
import DateRangeInputs from "./DateRangeInputs";
import PaymentsTable from "./PaymentsTable";
import { useAuth } from "../context/AuthContext";
import { useIsAdmin } from "../utils/useIsAdmin";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("token") || ""}` });

const money = (v) =>
  Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const EMPTY_SUMMARY = { count: 0, totalAmount: 0, average: 0, largest: 0, byMethod: { CASH: { count: 0, amount: 0 }, BANK_TRANSFER: { count: 0, amount: 0 } }, topParties: [] };
const EMPTY_PAGINATION = { page: 1, limit: 20, total: 0, pages: 1 };

const EMPTY_FILTERS = {
  search: "",
  preset: "all",
  from: null,
  to: null,
  method: "all",
  bankId: "all",
  partyId: "",
  branchId: "all",
  createdById: "all",
  attachment: "all",
  minAmount: "",
  maxAmount: "",
  sort: "date_desc",
};

const SORTS = [
  { value: "date_desc", label: "Newest first" },
  { value: "date_asc", label: "Oldest first" },
  { value: "amount_desc", label: "Highest amount" },
  { value: "amount_asc", label: "Lowest amount" },
];

const PRESETS = [
  { id: "all", label: "All time" },
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "lastMonth", label: "Last month" },
  { id: "year", label: "This year" },
];

function presetRange(id) {
  const now = new Date();
  switch (id) {
    case "today":
      return { from: now, to: now };
    case "yesterday": {
      const y = addDays(now, -1);
      return { from: y, to: y };
    }
    case "week":
      return { from: startOfWeek(now), to: endOfWeek(now) };
    case "month":
      return { from: startOfMonth(now), to: endOfMonth(now) };
    case "lastMonth": {
      const m = subMonths(now, 1);
      return { from: startOfMonth(m), to: endOfMonth(m) };
    }
    case "year":
      return { from: startOfYear(now), to: endOfYear(now) };
    default:
      return { from: null, to: null };
  }
}

function useDebouncedValue(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// the query string for the payments API, built from the filters
function buildQuery(partyType, f, extra = {}) {
  const p = new URLSearchParams({ partyType });
  if (f.search.trim()) p.set("search", f.search.trim());
  if (f.from) p.set("dateFrom", format(f.from, "yyyy-MM-dd"));
  if (f.to) p.set("dateTo", format(f.to, "yyyy-MM-dd"));
  if (f.method !== "all") p.set("method", f.method);
  if (f.bankId !== "all") p.set("bankId", f.bankId);
  if (f.partyId) p.set(partyType === "VENDOR" ? "vendorId" : "customerId", f.partyId);
  if (f.branchId !== "all") p.set("branchId", f.branchId);
  if (f.createdById !== "all") p.set("createdById", f.createdById);
  if (f.attachment === "with") p.set("hasAttachment", "true");
  if (f.attachment === "without") p.set("hasAttachment", "false");
  if (f.minAmount !== "") p.set("minAmount", f.minAmount);
  if (f.maxAmount !== "") p.set("maxAmount", f.maxAmount);
  const [sortBy, order] = f.sort.split("_");
  p.set("sortBy", sortBy);
  p.set("order", order);
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  return p.toString();
}

/* ─────────────────────────── summary cards ─────────────────────────── */
function SummaryCards({ isVendor, summary, loading, filtered }) {
  const total = summary.totalAmount || 0;
  const cash = summary.byMethod?.CASH || { count: 0, amount: 0 };
  const bank = summary.byMethod?.BANK_TRANSFER || { count: 0, amount: 0 };
  const cashPct = total > 0 ? (cash.amount / total) * 100 : 0;
  const bankPct = total > 0 ? (bank.amount / total) * 100 : 0;
  const top = summary.topParties || [];
  const topMax = Math.max(1, ...top.map((t) => t.amount));
  const sk = loading ? "animate-pulse" : "";

  const tone = isVendor
    ? { grad: "from-indigo-600 via-indigo-600 to-blue-600", chip: "bg-indigo-50 text-indigo-700" }
    : { grad: "from-violet-600 via-purple-600 to-fuchsia-600", chip: "bg-violet-50 text-violet-700" };

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4" data-testid="summary-cards">
      {/* total */}
      <div className={cn("relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white shadow-md", tone.grad)}>
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
        <div className="relative">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
              {isVendor ? "Paid to vendors" : "Received from customers"}
            </p>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className={cn("mt-2 text-3xl font-bold tabular-nums leading-tight", sk)} data-testid="card-total">
            {money(total)}
          </p>
          <p className="mt-1 text-xs text-white/80">
            SAR · {summary.count} payment{summary.count === 1 ? "" : "s"}
            {filtered && " · filtered"}
          </p>
        </div>
      </div>

      {/* cash vs bank */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Cash vs bank</p>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500">
            <CreditCard className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className="bg-amber-400 transition-all" style={{ width: `${cashPct}%` }} />
          <div className="bg-sky-500 transition-all" style={{ width: `${bankPct}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> <Banknote className="h-3 w-3" /> Cash
            </p>
            <p className="text-base font-bold tabular-nums text-slate-900" data-testid="card-cash">{money(cash.amount)}</p>
            <p className="text-[11px] text-slate-400">{cash.count} payment{cash.count === 1 ? "" : "s"}</p>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <span className="h-2 w-2 rounded-full bg-sky-500" /> <CreditCard className="h-3 w-3" /> Bank
            </p>
            <p className="text-base font-bold tabular-nums text-slate-900" data-testid="card-bank">{money(bank.amount)}</p>
            <p className="text-[11px] text-slate-400">{bank.count} payment{bank.count === 1 ? "" : "s"}</p>
          </div>
        </div>
      </div>

      {/* typical + biggest */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Payment size</p>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500">
            <TrendingUp className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 space-y-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Average</p>
            <p className="text-xl font-bold tabular-nums text-slate-900" data-testid="card-average">{money(summary.average)}</p>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
            <span className="text-[11px] font-medium text-slate-500">Largest</span>
            <span className="text-sm font-bold tabular-nums text-slate-800">{money(summary.largest)}</span>
          </div>
        </div>
      </div>

      {/* top parties */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Top {isVendor ? "vendors" : "customers"}
          </p>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500">
            <Trophy className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 space-y-2.5" data-testid="card-top">
          {top.length === 0 && <p className="py-3 text-center text-xs text-slate-400">Nothing to rank yet</p>}
          {top.map((t, i) => (
            <div key={t.id}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-700">
                  <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded text-[10px] font-bold", tone.chip)}>{i + 1}</span>
                  <span className="truncate" title={t.name}>{t.name}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-slate-800">{money(t.amount)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className={cn("h-full rounded-full", isVendor ? "bg-indigo-500" : "bg-violet-500")} style={{ width: `${(t.amount / topMax) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── filter field ───────────────────────────── */
const Field = ({ label, children, className }) => (
  <div className={cn("min-w-0 space-y-1", className)}>
    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
    {children}
  </div>
);

const rsStyles = {
  control: (b, s) => ({
    ...b,
    minHeight: 36,
    borderRadius: 8,
    fontSize: 14,
    boxShadow: s.isFocused ? "0 0 0 3px rgba(99,102,241,0.15)" : "none",
    borderColor: s.isFocused ? "#818cf8" : b.borderColor,
  }),
  menuPortal: (b) => ({ ...b, zIndex: 9999 }),
};

/* ═══════════════════════════════ the panel ═══════════════════════════════ */
export default function PaymentsPanel({
  partyType,
  initialSearch = "",
  refreshKey = 0,
  onTotal,
  onAdd,
  onView,
  onEdit,
  onDelete,
  onPreview,
}) {
  const isVendor = partyType === "VENDOR";
  const { hasPermission } = useAuth();
  const isAdmin = useIsAdmin();
  const canSeeAll = isAdmin || hasPermission("SALE_VIEW_ALL");

  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, search: initialSearch });
  const [showMore, setShowMore] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [payments, setPayments] = useState([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  // a search typed in the header arrives as ?search=…
  useEffect(() => {
    if (initialSearch) setFilters((f) => ({ ...f, search: initialSearch }));
  }, [initialSearch]);

  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));

  /* filter option lists */
  const [parties, setParties] = useState([]);
  const [banks, setBanks] = useState([]);
  const [branches, setBranches] = useState([]);
  const [users, setUsers] = useState([]);
  useEffect(() => {
    const ctrl = new AbortController();
    const get = (url, fn) =>
      fetch(`${API_BASE}${url}`, { headers: authHeaders(), signal: ctrl.signal })
        .then((r) => r.json())
        .then((j) => fn(j.data || []))
        .catch(() => {});
    get(isVendor ? "/api/vendors" : "/api/customers", (rows) =>
      setParties(rows.map((r) => ({ value: r.id, label: isVendor ? r.vendorName : r.customerName }))),
    );
    get("/api/banks", (rows) => setBanks(rows));
    if (canSeeAll) {
      get("/api/branches", setBranches);
      get("/api/users", (rows) => setUsers(rows.filter((u) => u.isActive !== false)));
    }
    return () => ctrl.abort();
  }, [isVendor, canSeeAll]);

  /* fetching */
  const debounced = useDebouncedValue(filters, 400);
  const debouncedKey = JSON.stringify(debounced);
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedKey, pageSize]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    fetch(`${API_BASE}/api/payments/vendor-customer?${buildQuery(partyType, debounced, { page, limit: pageSize })}`, {
      headers: authHeaders(),
      signal: ctrl.signal,
    })
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw new Error(j.error || "Failed to load payments");
        setPayments(j.data);
        setPagination(j.pagination || EMPTY_PAGINATION);
        setSummary({ ...EMPTY_SUMMARY, ...(j.summary || {}) });
        onTotal?.(j.pagination?.total ?? 0);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partyType, debouncedKey, page, pageSize, refreshKey]);

  /* active filters → chips */
  const bankName = (id) => banks.find((b) => b.id === id)?.bankName || "Bank";
  const chips = useMemo(() => {
    const c = [];
    const f = filters;
    if (f.search.trim()) c.push({ key: "search", label: `“${f.search.trim()}”`, clear: { search: "" } });
    if (f.from || f.to) {
      const label = f.preset !== "all" && f.preset !== "custom" ? PRESETS.find((p) => p.id === f.preset)?.label : `${f.from ? format(f.from, "dd MMM yy") : "…"} → ${f.to ? format(f.to, "dd MMM yy") : "…"}`;
      c.push({ key: "date", label, clear: { preset: "all", from: null, to: null } });
    }
    if (f.method !== "all") c.push({ key: "method", label: f.method === "CASH" ? "Cash" : "Bank transfer", clear: { method: "all", bankId: "all" } });
    if (f.bankId !== "all") c.push({ key: "bank", label: bankName(f.bankId), clear: { bankId: "all" } });
    if (f.partyId) c.push({ key: "party", label: parties.find((p) => p.value === f.partyId)?.label || (isVendor ? "Vendor" : "Customer"), clear: { partyId: "" } });
    if (f.branchId !== "all") c.push({ key: "branch", label: branches.find((b) => b.id === f.branchId)?.code || "Branch", clear: { branchId: "all" } });
    if (f.createdById !== "all") c.push({ key: "by", label: `By ${users.find((u) => u.id === f.createdById)?.fullName || "user"}`, clear: { createdById: "all" } });
    if (f.attachment !== "all") c.push({ key: "att", label: f.attachment === "with" ? "With attachment" : "No attachment", clear: { attachment: "all" } });
    if (f.minAmount !== "" || f.maxAmount !== "") c.push({ key: "amount", label: `Amount ${f.minAmount !== "" ? f.minAmount : "0"} – ${f.maxAmount !== "" ? f.maxAmount : "∞"}`, clear: { minAmount: "", maxAmount: "" } });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, parties, banks, branches, users]);
  const advancedCount = chips.filter((c) => ["method", "bank", "party", "branch", "by", "att", "amount"].includes(c.key)).length;
  const clearAll = () => setFilters({ ...EMPTY_FILTERS });

  const applyPreset = (id) => {
    const r = presetRange(id);
    set({ preset: id, from: r.from, to: r.to });
  };

  /* export every row of the current filter to CSV */
  const exportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const rows = [];
      let pg = 1;
      let pages = 1;
      do {
        const r = await fetch(`${API_BASE}/api/payments/vendor-customer?${buildQuery(partyType, debounced, { page: pg, limit: 200 })}`, { headers: authHeaders() });
        const j = await r.json();
        if (!j.success) throw new Error(j.error || "Export failed");
        rows.push(...j.data);
        pages = j.pagination?.pages || 1;
        pg += 1;
      } while (pg <= pages && pg <= 100);

      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const head = ["Voucher", "Date", isVendor ? "Vendor" : "Customer", "Amount (SAR)", "Method", "Bank", "Slip No", "Reference", "Branch", "Recorded by", "Remarks"];
      const body = rows.map((p) => [
        p.pvNo || "",
        p.transactionDate ? format(new Date(p.transactionDate), "yyyy-MM-dd") : "",
        p.isWalkIn ? "Walk-in Customer" : p.vendor?.vendorName || p.customer?.customerName || "",
        Number(p.amount || 0).toFixed(2),
        p.method === "BANK_TRANSFER" ? "Bank transfer" : "Cash",
        p.bank?.bankName || "",
        p.bankSlipNo || "",
        [p.sale?.invoice?.invoiceNo, p.sale?.documentNo].filter(Boolean).join(" / "),
        p.branch?.code || "",
        p.createdBy?.fullName || "",
        p.remarks || "",
      ]);
      const csv = "﻿" + [head, ...body].map((r) => r.map(esc).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${isVendor ? "vendor" : "customer"}-payments-${format(new Date(), "yyyy-MM-dd")}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      appToast.success(`Exported ${rows.length} payment${rows.length === 1 ? "" : "s"}`);
    } catch (e) {
      appToast.error(e.message || "Export failed");
    } finally {
      setExporting(false);
    }
  }, [debounced, partyType, isVendor]);

  const bankOptions = banks;
  const selectedParty = parties.find((p) => p.value === filters.partyId) || null;

  return (
    <div className="space-y-5">
      <SummaryCards isVendor={isVendor} summary={summary} loading={loading} filtered={chips.length > 0} />

      {/* ───────── filter bar ───────── */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80" data-testid="filter-bar">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={filters.search}
              onChange={(e) => set({ search: e.target.value })}
              placeholder={isVendor ? "Search vendor, voucher #, amount, slip #, remarks…" : "Search customer, invoice #, voucher #, amount, remarks…"}
              className="h-9 rounded-xl border-slate-200 bg-slate-50/70 pl-9 focus-visible:bg-white"
              data-testid="search-input"
            />
          </div>

          <Select value={filters.sort} onValueChange={(v) => set({ sort: v })}>
            <SelectTrigger size="sm" className="h-9 w-[160px] rounded-xl" aria-label="Sort">
              <ArrowDownUp className="h-3.5 w-3.5 text-slate-400" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            onClick={() => setShowMore((v) => !v)}
            className={cn("h-9 gap-2 rounded-xl", showMore && "border-indigo-300 bg-indigo-50 text-indigo-700")}
            data-testid="toggle-filters"
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
            {advancedCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">{advancedCount}</span>}
          </Button>

          <Button type="button" variant="outline" onClick={exportCsv} disabled={exporting || loading || pagination.total === 0} className="h-9 gap-2 rounded-xl" data-testid="export-btn">
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Export
          </Button>

          {typeof onAdd === "function" && (
            <Button type="button" onClick={onAdd} className={cn("h-9 gap-2 rounded-xl", isVendor ? "bg-indigo-600 hover:bg-indigo-700" : "bg-violet-600 hover:bg-violet-700")} data-testid="add-payment">
              <Plus className="h-4 w-4" /> Add payment
            </Button>
          )}
        </div>

        {/* date presets + range */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/80 p-1">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                data-testid={`preset-${p.id}`}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all",
                  filters.preset === p.id ? "bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <DateRangeInputs
            from={filters.from || undefined}
            to={filters.to || undefined}
            onChange={(r) => set({ preset: "custom", from: r.from, to: r.to })}
            compact
          />
        </div>

        {/* advanced */}
        {showMore && (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="advanced-filters">
            <Field label={isVendor ? "Vendor" : "Customer"}>
              <ReactSelect
                options={parties}
                value={selectedParty}
                onChange={(o) => set({ partyId: o?.value || "" })}
                isClearable
                placeholder={isVendor ? "All vendors" : "All customers"}
                menuPortalTarget={document.body}
                styles={rsStyles}
                aria-label="Party"
              />
            </Field>

            <Field label="Method">
              <div className="flex gap-1 rounded-lg bg-slate-100/80 p-1">
                {[
                  { v: "all", l: "All" },
                  { v: "CASH", l: "Cash", icon: Banknote },
                  { v: "BANK_TRANSFER", l: "Bank", icon: CreditCard },
                ].map(({ v, l, icon: Icon }) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => set({ method: v, bankId: v === "CASH" ? "all" : filters.bankId })}
                    data-testid={`method-${v}`}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-all",
                      filters.method === v ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-800",
                    )}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5" />} {l}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Bank account">
              <Select value={filters.bankId} onValueChange={(v) => set({ bankId: v, method: v !== "all" ? "BANK_TRANSFER" : filters.method })} disabled={filters.method === "CASH"}>
                <SelectTrigger size="sm" className="h-9 w-full rounded-lg" aria-label="Bank">
                  <SelectValue placeholder="All banks" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All banks</SelectItem>
                  {bankOptions.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.bankName}{b.accountNumber ? ` · ${String(b.accountNumber).slice(-4)}` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Attachment">
              <Select value={filters.attachment} onValueChange={(v) => set({ attachment: v })}>
                <SelectTrigger size="sm" className="h-9 w-full rounded-lg" aria-label="Attachment">
                  <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any</SelectItem>
                  <SelectItem value="with">With attachment</SelectItem>
                  <SelectItem value="without">Missing attachment</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            {canSeeAll && (
              <Field label="Branch">
                <Select value={filters.branchId} onValueChange={(v) => set({ branchId: v })}>
                  <SelectTrigger size="sm" className="h-9 w-full rounded-lg" aria-label="Branch">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}{b.code ? ` (${b.code})` : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {canSeeAll && (
              <Field label="Recorded by">
                <Select value={filters.createdById} onValueChange={(v) => set({ createdById: v })}>
                  <SelectTrigger size="sm" className="h-9 w-full rounded-lg" aria-label="Recorded by">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Anyone</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.fullName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            <Field label="Amount range (SAR)" className="sm:col-span-2 lg:col-span-2">
              <div className="flex items-center gap-2">
                <Input type="number" min="0" inputMode="decimal" placeholder="Min" value={filters.minAmount} onChange={(e) => set({ minAmount: e.target.value })} className="h-9 rounded-lg" data-testid="min-amount" />
                <span className="text-slate-300">–</span>
                <Input type="number" min="0" inputMode="decimal" placeholder="Max" value={filters.maxAmount} onChange={(e) => set({ maxAmount: e.target.value })} className="h-9 rounded-lg" data-testid="max-amount" />
              </div>
            </Field>
          </div>
        )}

        {/* active filter chips */}
        {chips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3" data-testid="chips">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Active</span>
            {chips.map((c) => (
              <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 py-1 pl-2.5 pr-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-100">
                {c.label}
                <button type="button" onClick={() => set(c.clear)} aria-label={`Remove ${c.key} filter`} className="grid h-4 w-4 place-items-center rounded-full hover:bg-indigo-200">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button type="button" onClick={clearAll} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600" data-testid="clear-all">
              <FilterX className="h-3.5 w-3.5" /> Clear all
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
          <Users className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <PaymentsTable
        partyType={partyType}
        payments={payments}
        loading={loading}
        hasFilters={chips.length > 0}
        onClearFilters={clearAll}
        onAdd={onAdd}
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
        onPreview={onPreview}
        page={page}
        pageSize={pageSize}
        total={pagination.total}
        totalPages={pagination.pages}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
