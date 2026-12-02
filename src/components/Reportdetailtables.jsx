"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Search, Download, Receipt, Undo2, TrendingUp, ChevronLeft, ChevronRight, Info } from "lucide-react";

import { Button } from "../../shadcn/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../shadcn/components/ui/card";
import { Input } from "../../shadcn/components/ui/input";
import { Badge } from "../../shadcn/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../shadcn/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../shadcn/components/ui/tooltip";
import { money, moneyExact, downloadCsv } from "../utils/reportUtils";
import { tabbyFromNet } from "./paymentBreakdown";

const PAGE_SIZE = 10;

const STATUS_TONE = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PARTIAL: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  DUE: "bg-rose-50 text-rose-700 border-rose-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-slate-100 text-slate-600 border-slate-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

const StatusBadge = ({ value }) =>
  !value ? (
    <span className="text-slate-300">—</span>
  ) : (
    <Badge
      variant="outline"
      className={`font-medium ${STATUS_TONE[value] || "bg-slate-50 text-slate-600 border-slate-200"}`}
    >
      {value}
    </Badge>
  );

const fmtDate = (d) => (d ? format(new Date(d), "MMM dd, yyyy") : "—");

const TABS = [
  { key: "sales", label: "Sales", icon: TrendingUp },
  { key: "refunds", label: "Refunds", icon: Undo2 },
  { key: "expenses", label: "Expenses", icon: Receipt },
];

function usePagedSearch(rows, searchFields) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    if (!query.trim()) return rows;
    const q = query.trim().toLowerCase();
    return rows.filter((row) =>
      searchFields.some((f) => String(row[f] ?? "").toLowerCase().includes(q)),
    );
  }, [rows, query, searchFields]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const setQueryAndReset = (v) => {
    setQuery(v);
    setPage(1);
  };

  return { query, setQuery: setQueryAndReset, page: safePage, setPage, pageCount, filtered, paged };
}

function EmptyState({ label }) {
  return (
    <div className="py-16 text-center text-sm text-slate-400">{label}</div>
  );
}

function Pagination({ page, pageCount, setPage, total }) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between px-1 pt-3 text-sm text-slate-500">
      <span>
        Page {page} of {pageCount} · {total} record{total === 1 ? "" : "s"}
      </span>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          disabled={page >= pageCount}
          onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export default function ReportDetailTables({ sales = [], refunds = [], expenses = [], loading, customers = [] }) {
  const [tab, setTab] = useState("sales");

  // Tabby/Tamara sales are stored net-of-fees (paidAmount zeroed, sellPrice
  // holding the net settlement amount) — reverse that here to show what the
  // customer's original order was actually worth, same math as the sales
  // tab's Payment Breakdown summary and the Excel export.
  const customerTypeById = useMemo(
    () => new Map(customers.map((c) => [c.id, c.customerType])),
    [customers],
  );
  // Returns the full { orderAmount, deducted, vat, totalDeduction, netAmount }
  // breakdown (or null when the row isn't a Tabby/Tamara credit sale) — the
  // order amount is shown in the cell, the rest surfaces in its info tooltip.
  const tabbyBreakdown = (sale) => {
    if (String(sale.paymentMethod).toUpperCase() !== "CREDIT") return null;
    if (customerTypeById.get(sale.customerId) !== "TABBY_OR_TAMARA") return null;
    return tabbyFromNet(sale.sellPrice);
  };
  const hasTabbyRows = sales.some((s) => tabbyBreakdown(s) != null);
  // POS rows come pre-computed from the backend (order amount reverse-calculated
  // from the stored net amount + commission rate, per POS leg).
  const hasPosRows = sales.some((s) => s.hasPos);

  const salesSearch = usePagedSearch(sales, [
    "invoiceNumber",
    "customer",
    "vendor",
    "agent",
    "airline",
    "pnr",
  ]);
  const refundsSearch = usePagedSearch(refunds, [
    "invoiceNumber",
    "customer",
    "vendor",
    "agent",
    "refundReason",
  ]);
  const expensesSearch = usePagedSearch(expenses, ["category", "branchName", "agent", "description"]);

  const active = tab === "sales" ? salesSearch : tab === "refunds" ? refundsSearch : expensesSearch;

  const handleExport = () => {
    if (tab === "sales") {
      downloadCsv(
        `sales-detail-${format(new Date(), "yyyyMMdd-HHmm")}.csv`,
        ["Date", "Invoice #", "Airline", "Vendor", "Customer", "Tabby/Tamara Order Price", "POS Order Amount", "POS Card Type", "POS Commission Rate", "POS Commission", "POS Fee VAT", "POS Net Amount", "Agent", "Method", "Payment Status", "Status", "Net", "Sell", "VAT", "Profit", "Paid"],
        salesSearch.filtered.map((s) => [
          s.date ? format(new Date(s.date), "yyyy-MM-dd") : "",
          s.invoiceNumber,
          s.airline,
          s.vendor,
          s.customer || "Walk-in",
          tabbyBreakdown(s)?.orderAmount?.toFixed(2) || "",
          s.hasPos ? s.posOrderAmount?.toFixed(2) : "",
          s.hasPos ? s.posLegs.map((l) => l.cardType || "").filter(Boolean).join(" / ") : "",
          s.hasPos
            ? s.posLegs.map((l) => (l.commissionRate != null ? `${l.commissionRate}%` : "")).filter(Boolean).join(" / ")
            : "",
          s.hasPos ? s.posCommission?.toFixed(2) : "",
          s.hasPos ? (s.posFeeVat || 0).toFixed(2) : "",
          s.hasPos ? s.posNetAmount?.toFixed(2) : "",
          s.agent,
          s.paymentMethod,
          s.paymentStatus,
          s.status,
          s.netPrice?.toFixed(2),
          s.sellPrice?.toFixed(2),
          s.vatTotal?.toFixed(2),
          s.profit?.toFixed(2),
          s.paidAmount?.toFixed(2),
        ]),
      );
    } else if (tab === "refunds") {
      downloadCsv(
        `refunds-detail-${format(new Date(), "yyyyMMdd-HHmm")}.csv`,
        ["Date", "Invoice #", "Vendor", "Customer", "Agent", "Status", "Original", "Customer Refund", "Vendor Refund", "Fee", "Cancellation Charges", "Net Cost"],
        refundsSearch.filtered.map((r) => [
          r.date ? format(new Date(r.date), "yyyy-MM-dd") : "",
          r.invoiceNumber,
          r.vendor,
          r.customer,
          r.agent,
          r.status,
          r.originalAmount?.toFixed(2),
          r.customerRefundAmount?.toFixed(2),
          r.vendorRefundAmount?.toFixed(2),
          r.refundFee?.toFixed(2),
          r.cancellationCharges?.toFixed(2),
          r.netCostToUs?.toFixed(2),
        ]),
      );
    } else {
      downloadCsv(
        `expenses-detail-${format(new Date(), "yyyyMMdd-HHmm")}.csv`,
        ["Date", "Category", "Branch", "Payment Mode", "Agent", "Amount", "Description"],
        expensesSearch.filtered.map((e) => [
          e.expenseDate ? format(new Date(e.expenseDate), "yyyy-MM-dd") : "",
          e.category,
          e.branchName,
          e.paymentMode,
          e.agent,
          e.amount?.toFixed(2),
          e.description,
        ]),
      );
    }
  };

  const summary = useMemo(() => {
    if (tab === "sales") {
      const rows = salesSearch.filtered;
      return [
        { label: "Sell total", value: money(rows.reduce((s, r) => s + (r.sellPrice || 0), 0)) },
        { label: "Profit total", value: money(rows.reduce((s, r) => s + (r.profit || 0), 0)) },
        { label: "VAT total", value: money(rows.reduce((s, r) => s + (r.vatTotal || 0), 0)) },
        ...(rows.some((r) => r.hasPos)
          ? [{ label: "POS order total", value: money(rows.reduce((s, r) => s + (r.posOrderAmount || 0), 0)) }]
          : []),
      ];
    }
    if (tab === "refunds") {
      const rows = refundsSearch.filtered;
      return [
        { label: "Refunded to customers", value: money(rows.reduce((s, r) => s + (r.netRefundToCustomer || 0), 0)) },
        { label: "Cancellation charges", value: money(rows.reduce((s, r) => s + (r.cancellationCharges || 0), 0)) },
      ];
    }
    const rows = expensesSearch.filtered;
    return [{ label: "Expense total", value: money(rows.reduce((s, r) => s + (r.amount || 0), 0)) }];
  }, [tab, salesSearch.filtered, refundsSearch.filtered, expensesSearch.filtered]);

  return (
    <Card className="border-slate-200 py-5 gap-4">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-base">Transaction Details</CardTitle>
          <CardDescription>Full row-level detail behind the summary above</CardDescription>
        </div>
        <Button variant="outline" size="sm" className="gap-2 w-fit" onClick={handleExport}>
          <Download className="h-3.5 w-3.5" /> Export {TABS.find((t) => t.key === tab)?.label} CSV
        </Button>
      </CardHeader>
      <CardContent>
        {/* Tab switcher */}
        <div className="flex items-center gap-1 border-b border-slate-100 mb-4">
          {TABS.map(({ key, label, icon: Icon }) => {
            const count = key === "sales" ? sales.length : key === "refunds" ? refunds.length : expenses.length;
            return (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  tab === key
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                <span className="text-xs text-slate-400">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Search + summary chips */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={active.query}
              onChange={(e) => active.setQuery(e.target.value)}
              placeholder={`Search ${tab}...`}
              className="pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {summary.map((s) => (
              <Badge key={s.label} variant="secondary" className="bg-slate-50 text-slate-600 font-normal">
                {s.label}: <span className="ml-1 font-semibold text-slate-800">{s.value}</span>
              </Badge>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">Loading transaction detail…</div>
        ) : (
          <>
            {tab === "sales" &&
              (salesSearch.paged.length === 0 ? (
                <EmptyState label="No sales match this filter." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Airline</TableHead>
                        <TableHead>Vendor</TableHead>
                        <TableHead>Doc No.</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Agent</TableHead>
                        <TableHead>Method</TableHead>
                        {hasTabbyRows && (
                          <TableHead className="">Tabby/Tamara OP</TableHead>
                        )}
                        {hasPosRows && <TableHead className="">POS Order Amount</TableHead>}
                        <TableHead className="">Net</TableHead>
                        <TableHead className="">Sell</TableHead>
                        <TableHead className="">VAT</TableHead>
                        <TableHead className="">Profit</TableHead>
                        <TableHead>Payment</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {salesSearch.paged.map((s) => {
                        const tb = tabbyBreakdown(s);
                        return (
                        <TableRow key={s.id}>
                          <TableCell className="whitespace-nowrap text-slate-500">{fmtDate(s.date)}</TableCell>
                          <TableCell className="font-medium">{s.invoiceNumber || "—"}</TableCell>
                          <TableCell>{s.airline}</TableCell>
                          <TableCell>{s.vendor}</TableCell>
                          <TableCell>{s.documentNo}</TableCell>
                          <TableCell>
                            {s.customer || <span className="italic text-slate-400">Walk-in</span>}
                          </TableCell>
                          <TableCell>{s.agent}</TableCell>
                          <TableCell className="text-slate-500">{s.paymentMethod?.replace("_", " ")}</TableCell>
                          {hasTabbyRows && (
                            <TableCell className="text-right tabular-nums text-fuchsia-700">
                              {tb ? (
                                <span className="inline-flex items-center justify-end gap-1">
                                  {money(tb.orderAmount)}
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Info className="h-3 w-3 text-fuchsia-400 hover:text-fuchsia-600 cursor-help shrink-0" />
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                      <div className="space-y-1 min-w-[170px]">
                                        <div className="flex justify-between gap-4">
                                          <span className="opacity-80">Order Amount</span>
                                          <span className="font-semibold">{money(tb.orderAmount)}</span>
                                        </div>
                                        <div className="flex justify-between gap-4">
                                          <span className="opacity-80">Fee (6.99% + 1.5 SAR)</span>
                                          <span className="font-semibold">{money(tb.deducted)}</span>
                                        </div>
                                        <div className="flex justify-between gap-4">
                                          <span className="opacity-80">VAT 15%</span>
                                          <span className="font-semibold">{money(tb.vat)}</span>
                                        </div>
                                        <div className="flex justify-between gap-4 border-t border-white/20 pt-1">
                                          <span className="opacity-80">Total Deducted</span>
                                          <span className="font-semibold">{money(tb.totalDeduction)}</span>
                                        </div>
                                        <div className="flex justify-between gap-4">
                                          <span className="opacity-80">Sell Amount</span>
                                          <span className="font-semibold">{money(tb.netAmount)}</span>
                                        </div>
                                      </div>
                                    </TooltipContent>
                                  </Tooltip>
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </TableCell>
                          )}
                          {hasPosRows && (
                            <TableCell className="text-right tabular-nums text-cyan-700">
                              {s.hasPos ? (
                                <span className="inline-flex items-center justify-end gap-1">
                                  {money(s.posOrderAmount)}
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Info className="h-3 w-3 text-cyan-400 hover:text-cyan-600 cursor-help shrink-0" />
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                      <div className="space-y-2 min-w-[190px]">
                                        {s.posLegs.map((l, i) => (
                                          <div key={i} className="space-y-1">
                                            <div className="font-semibold">
                                              {l.cardType || "POS"}
                                              {l.commissionRate != null ? ` (${l.commissionRate}%)` : ""}
                                            </div>
                                            {(l.bankName || l.terminalId) && (
                                              <div className="opacity-70 text-[11px]">
                                                {[l.bankName, l.terminalId && `Terminal ${l.terminalId}`]
                                                  .filter(Boolean)
                                                  .join(" · ")}
                                              </div>
                                            )}
                                            <div className="flex justify-between gap-4">
                                              <span className="opacity-80">Order Amount</span>
                                              <span className="font-semibold">{money(l.orderAmount)}</span>
                                            </div>
                                            <div className="flex justify-between gap-4">
                                              <span className="opacity-80">Commission</span>
                                              <span className="font-semibold">{money(l.commission)}</span>
                                            </div>
                                            {l.feeVat > 0 && (
                                              <div className="flex justify-between gap-4">
                                                <span className="opacity-80">VAT on commission</span>
                                                <span className="font-semibold">{money(l.feeVat)}</span>
                                              </div>
                                            )}
                                            <div className="flex justify-between gap-4 border-t border-white/20 pt-1">
                                              <span className="opacity-80">Net Amount</span>
                                              <span className="font-semibold">{money(l.netAmount)}</span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </TooltipContent>
                                  </Tooltip>
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </TableCell>
                          )}
                          <TableCell className="text-right tabular-nums">{moneyExact(s.netPrice)}</TableCell>
                          <TableCell className="text-right tabular-nums">{moneyExact(s.sellPrice)}</TableCell>
                          <TableCell className="text-right tabular-nums text-slate-500">{money(s.vatTotal)}</TableCell>
                          <TableCell
                            className={`text-right tabular-nums font-medium ${s.profit < 0 ? "text-rose-600" : "text-emerald-700"}`}
                          >
                            {money(s.profit)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge value={s.paymentStatus} />
                          </TableCell>
                          <TableCell>
                            <StatusBadge value={s.status} />
                          </TableCell>
                        </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ))}

            {tab === "refunds" &&
              (refundsSearch.paged.length === 0 ? (
                <EmptyState label="No refunds match this filter." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Vendor</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Agent</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Original</TableHead>
                        <TableHead className="text-right">To Customer</TableHead>
                        <TableHead className="text-right">Cancellation Chg.</TableHead>
                        <TableHead className="text-right">Net Cost</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {refundsSearch.paged.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="whitespace-nowrap text-slate-500">{fmtDate(r.date)}</TableCell>
                          <TableCell className="font-medium">{r.invoiceNumber}</TableCell>
                          <TableCell>{r.vendor}</TableCell>
                          <TableCell>{r.customer}</TableCell>
                          <TableCell>{r.agent}</TableCell>
                          <TableCell>
                            <StatusBadge value={r.status} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{money(r.originalAmount)}</TableCell>
                          <TableCell className="text-right tabular-nums">{money(r.netRefundToCustomer)}</TableCell>
                          <TableCell className="text-right tabular-nums text-emerald-700">
                            {money(r.cancellationCharges)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-rose-600">
                            {money(r.netCostToUs)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ))}

            {tab === "expenses" &&
              (expensesSearch.paged.length === 0 ? (
                <EmptyState label="No expenses match this filter." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Branch</TableHead>
                        <TableHead>Payment Mode</TableHead>
                        <TableHead>Agent</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {expensesSearch.paged.map((e) => (
                        <TableRow key={e.id}>
                          <TableCell className="whitespace-nowrap text-slate-500">{fmtDate(e.expenseDate)}</TableCell>
                          <TableCell className="font-medium">{e.category?.replace(/_/g, " ")}</TableCell>
                          <TableCell>{e.branchName}</TableCell>
                          <TableCell className="text-slate-500">{e.paymentMode?.replace("_", " ")}</TableCell>
                          <TableCell>{e.agent}</TableCell>
                          <TableCell className="text-slate-500 max-w-[220px] truncate">{e.description || "—"}</TableCell>
                          <TableCell className="text-right tabular-nums font-medium text-rose-600">
                            {money(e.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ))}

            <Pagination
              page={active.page}
              pageCount={active.pageCount}
              setPage={active.setPage}
              total={active.filtered.length}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}