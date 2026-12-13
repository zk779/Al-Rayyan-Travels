"use client";

import { Button } from "../../shadcn/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../shadcn/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../shadcn/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../shadcn/components/ui/dropdown-menu";
import { Skeleton } from "../../shadcn/components/ui/skeleton";
import {
  MoreVertical,
  Edit2,
  Trash2,
  CreditCard,
  Banknote,
  Eye,
  FileText,
  Paperclip,
  Receipt,
  Split,
  Plus,
  ChevronLeft,
  ChevronRight,
  FilterX,
  Building,
} from "lucide-react";
import { cn } from "../../shadcn/lib/utils";

const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100];

const money = (v) =>
  Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ─── Badges & small presentational helpers ────────────────────────────────
// Exported (not just local) because PaymentPage's detail drawer also needs
// MethodBadge / CategoryBadge for the same visual language.
export function MethodBadge({ method }) {
  return method === "BANK_TRANSFER" ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
      <CreditCard className="h-3 w-3" /> Bank
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700">
      <Banknote className="h-3 w-3" /> Cash
    </span>
  );
}

export function CategoryBadge({ category }) {
  if (!category) return null;
  return category === "DEBIT" ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-600">
      Debit
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-600">
      Credit
    </span>
  );
}

// A payment is "walk-in" when it's a CUSTOMER-type payment tied to exactly
// one sale (saleId set) but has no actual customer attached. Prefer the
// backend's own `isWalkIn` flag if present; fall back to deriving it here
// so this still works against older cached responses.
function isWalkInPayment(p) {
  if (typeof p.isWalkIn === "boolean") return p.isWalkIn;
  return !p.customerId && !p.vendorId && !!p.saleId;
}

// For a single-sale payment (walk-in or customer-linked), build a compact
// "Invoice X · Doc# Y" reference string from the linked sale, if present.
function saleReference(sale) {
  if (!sale) return null;
  const parts = [];
  if (sale.invoice?.invoiceNo) parts.push(`Invoice ${sale.invoice.invoiceNo}`);
  if (sale.documentNo) parts.push(`Doc# ${sale.documentNo}`);
  return parts.length ? parts.join(" · ") : null;
}

// Count of distinct sales this payment's ledger entries touch — used to
// flag a genuine multi-invoice split payment (2+ distinct saleIds across
// its entries) versus a single-sale or non-sale (plain vendor/customer)
// payment.
function distinctSaleCount(ledgerEntries) {
  if (!Array.isArray(ledgerEntries)) return 0;
  return new Set(ledgerEntries.filter((e) => e.saleId).map((e) => e.saleId)).size;
}

const AVATAR_TONES = [
  "from-indigo-500 to-indigo-600",
  "from-sky-500 to-cyan-600",
  "from-violet-500 to-purple-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
];
const toneFor = (name = "") => AVATAR_TONES[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];

function InitialsAvatar({ name, isWalkIn }) {
  if (isWalkIn) {
    return (
      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm bg-gradient-to-br from-slate-400 to-slate-500">
        <Receipt className="w-4 h-4 text-white" />
      </div>
    );
  }
  const initials =
    name
      ?.split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  return (
    <div
      className={cn(
        "w-9 h-9 rounded-xl flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0 shadow-sm bg-gradient-to-br",
        toneFor(name),
      )}
    >
      {initials}
    </div>
  );
}

function TableSkeleton({ cols }) {
  return (
    <>
      {[...Array(5)].map((_, i) => (
        <TableRow key={i}>
          {[...Array(cols)].map((__, j) => (
            <TableCell key={j}>
              <Skeleton className="h-4 w-full" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

// voucher, party, amount, date, method/bank, recorded by, remarks, actions
const COL_COUNT = 8;
const TH = "text-[11px] font-semibold text-slate-500 uppercase tracking-wider";

// ─── Pagination bar — server-side paging
function PaginationBar({ page, pageSize, total, totalPages, onPageChange, onPageSizeChange }) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <span>Rows per page</span>
        <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
          <SelectTrigger className="w-[80px] h-8 bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZE_OPTIONS.map((n) => (
              <SelectItem key={n} value={String(n)}>{n}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="text-sm text-slate-500">
        {total === 0 ? "No results" : `Showing ${from}-${to} of ${total}`}
      </div>

      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" className="bg-white" onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm px-2 whitespace-nowrap text-slate-600">
          Page {page} of {totalPages || 1}
        </span>
        <Button variant="outline" size="sm" className="bg-white" onClick={() => onPageChange(page + 1)} disabled={page >= totalPages}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// ─── Payments Table ────────────────────────────────────────────────────────
// Just the table — the search/filters, summary cards and Add button live in PaymentsPanel.
export default function PaymentsTable({
  partyType,
  payments,
  loading,
  hasFilters,
  onClearFilters,
  onAdd,
  onView,
  onEdit,
  onDelete,
  onPreview,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
}) {
  const isVendor = partyType === "VENDOR";
  const canAdd = typeof onAdd === "function";
  const canEdit = typeof onEdit === "function";
  const canDelete = typeof onDelete === "function";

  return (
    <div className="rounded-2xl border border-slate-200/80 overflow-hidden bg-white shadow-sm">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50 hover:bg-slate-50 border-slate-100">
              <TableHead className={TH}>Voucher</TableHead>
              <TableHead className={TH}>{isVendor ? "Vendor" : "Customer"}</TableHead>
              <TableHead className={cn(TH, "text-right")}>Amount</TableHead>
              <TableHead className={TH}>Date</TableHead>
              <TableHead className={TH}>Method</TableHead>
              <TableHead className={TH}>Recorded by</TableHead>
              <TableHead className={TH}>Remarks</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableSkeleton cols={COL_COUNT} />}

            {!loading &&
              payments.map((p) => {
                const walkIn = !isVendor && isWalkInPayment(p);
                const saleCount = !isVendor ? distinctSaleCount(p.ledgerEntries) : 0;
                const isMultiInvoice = !isVendor && !walkIn && saleCount >= 2;
                const saleRef = !isVendor && !isMultiInvoice ? saleReference(p.sale) : null;
                const displayName = walkIn
                  ? "Walk-in Customer"
                  : (p.vendor?.vendorName ?? p.customer?.customerName ?? "—");
                const date = new Date(p.transactionDate);

                return (
                  <TableRow
                    key={p.id}
                    className="hover:bg-indigo-50/30 cursor-pointer border-slate-100 group transition-colors"
                    onClick={() => onView(p)}
                  >
                    <TableCell>
                      {p.pvNo ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold font-mono bg-slate-100 text-slate-700">
                          {p.pvNo}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                      {p.branch?.code && (
                        <span className="mt-1 flex items-center gap-1 text-[10px] text-slate-400" title={p.branch.name}>
                          <Building className="h-2.5 w-2.5" />
                          {p.branch.code}
                        </span>
                      )}
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-3">
                        <InitialsAvatar name={displayName} isWalkIn={walkIn} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                "text-sm font-semibold truncate max-w-[220px]",
                                walkIn ? "text-slate-500 italic" : "text-slate-800",
                              )}
                              title={displayName}
                            >
                              {displayName}
                            </span>
                            {isVendor && <CategoryBadge category={p.vendor?.category} />}
                            {isMultiInvoice && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-violet-50 text-violet-600 flex-shrink-0">
                                <Split className="h-2.5 w-2.5" />
                                {saleCount} invoices
                              </span>
                            )}
                          </div>
                          {saleRef && (
                            <span className="text-xs text-slate-400 truncate block max-w-[240px]" title={saleRef}>
                              {saleRef}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="text-right">
                      <span className={cn("text-sm font-bold tabular-nums", isVendor ? "text-rose-600" : "text-emerald-600")}>
                        {isVendor ? "−" : "+"} {money(p.amount)}
                      </span>
                      <span className="block text-[10px] text-slate-400">SAR</span>
                    </TableCell>

                    <TableCell>
                      <span className="text-sm font-medium text-slate-700 block">
                        {date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {date.toLocaleDateString("en-GB", { weekday: "short" })}
                      </span>
                    </TableCell>

                    <TableCell>
                      <MethodBadge method={p.method} />
                      {p.method === "BANK_TRANSFER" && p.bank?.bankName && (
                        <span className="mt-1 block text-[11px] text-slate-500 truncate max-w-[150px]" title={p.bank.bankName}>
                          {p.bank.bankName}
                        </span>
                      )}
                      {p.bankSlipNo && (
                        <span className="block text-[10px] text-slate-400 truncate max-w-[150px]" title={`Slip # ${p.bankSlipNo}`}>
                          Slip #{p.bankSlipNo}
                        </span>
                      )}
                    </TableCell>

                    <TableCell>
                      {p.createdBy?.fullName ? (
                        <span className="text-sm text-slate-600 truncate block max-w-[140px]" title={p.createdBy.fullName}>
                          {p.createdBy.fullName}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </TableCell>

                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-slate-500 truncate max-w-[150px] block" title={p.remarks || undefined}>
                          {p.remarks || <span className="text-slate-300">—</span>}
                        </span>
                        {p.attachmentUrl && (
                          <button
                            type="button"
                            onClick={() => onPreview(p.attachmentUrl)}
                            title="View attachment"
                            aria-label="View attachment"
                            className="shrink-0 grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-slate-500 hover:bg-indigo-100 hover:text-indigo-700 transition-colors"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>

                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onView(p)}>
                            <Eye className="h-4 w-4 mr-2" /> View Details
                          </DropdownMenuItem>
                          {canEdit && (
                            <DropdownMenuItem onClick={() => onEdit(p)}>
                              <Edit2 className="h-4 w-4 mr-2" /> Edit
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <DropdownMenuItem onClick={() => onDelete(p)} className="text-red-600 focus:text-red-600">
                              <Trash2 className="h-4 w-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}

            {!loading && payments.length === 0 && (
              <TableRow>
                <TableCell colSpan={COL_COUNT} className="text-center py-16">
                  <div className="flex flex-col items-center gap-3 text-slate-400">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-100">
                      <FileText className="h-7 w-7 opacity-60" />
                    </span>
                    <p className="text-sm font-medium text-slate-500">No payments found</p>
                    {hasFilters ? (
                      <>
                        <p className="text-xs">Nothing matches the current filters.</p>
                        <Button size="sm" variant="outline" onClick={onClearFilters} className="gap-2 mt-1">
                          <FilterX className="h-3.5 w-3.5" /> Clear filters
                        </Button>
                      </>
                    ) : (
                      canAdd && (
                        <Button size="sm" variant="outline" onClick={onAdd} className="gap-2 mt-1">
                          <Plus className="h-3.5 w-3.5" /> Add your first payment
                        </Button>
                      )
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {!loading && payments.length > 0 && typeof total === "number" && (
        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </div>
  );
}
