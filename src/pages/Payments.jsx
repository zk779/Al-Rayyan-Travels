"use client";

import { useEffect, useState, useCallback } from "react";
import { useUrlSearch } from "../utils/useUrlSearch";
import { Button } from "../../shadcn/components/ui/button";
import { Input } from "../../shadcn/components/ui/input";
import { Label } from "../../shadcn/components/ui/label";
import PaymentBranchPicker from "../components/PaymentBranchPicker";
import { Textarea } from "../../shadcn/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../shadcn/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../../shadcn/components/ui/sheet";
import { Skeleton } from "../../shadcn/components/ui/skeleton";
import { cn } from "../../shadcn/lib/utils";
import {
  Building2,
  User,
  Receipt,
  RefreshCw,
  AlertCircle,
  FileText,
  Paperclip,
  ExternalLink,
  Banknote,
  CreditCard,
  SaudiRiyal,
} from "lucide-react";
import { MethodBadge, CategoryBadge } from "../components/PaymentsTable";
import PaymentsPanel from "../components/PaymentsPanel";
import { appToast } from "../../shadcn/components/ui/appToast";

// TODO: point this at your existing edit-payment component. It's assumed to
// accept { payment, onClose, onSuccess } — adjust the import path and props
// below to match whatever you actually built. Paste that file's code and I'll
// wire this up exactly.
import EditVendorPayment from "./EditVendorPayment";
import EditCustomerPayment from "./EditCustomerPayment";
import VendorDepositTab from "../components/PaymentComponents/VendorPayment";
import CustomerDepositTab from "../components/PaymentComponents/CustomerPayment";
import { useAuth } from "../context/AuthContext"; // ✅ ADD THIS

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

// ─── Auth ──────────────────────────────────────────────────────────────────
const getToken = () => {
  try {
    return localStorage.getItem("token") || "";
  } catch {
    return "";
  }
};

const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${getToken()}`,
});

// A CUSTOMER-type payment tied to exactly one sale (saleId set) — whether
// it has a real customer attached or not. EditCustomerPayment is built for
// the multi-invoice saleAllocations flow, which doesn't apply here — these
// get routed to EditSalePayment instead.
const isSingleSalePayment = (p) => p?.partyType === "CUSTOMER" && !!p?.saleId;
const isWalkInPayment = (p) =>
  typeof p?.isWalkIn === "boolean"
    ? p.isWalkIn
    : isSingleSalePayment(p) && !p?.customerId;

function saleReference(sale) {
  if (!sale) return null;
  const parts = [];
  if (sale.invoice?.invoiceNo) parts.push(`Invoice ${sale.invoice.invoiceNo}`);
  if (sale.documentNo) parts.push(`Doc# ${sale.documentNo}`);
  return parts.length ? parts.join(" · ") : null;
}

function partyDisplayName(p) {
  if (isWalkInPayment(p)) return "Walk-in Customer";
  return p?.vendor?.vendorName ?? p?.customer?.customerName ?? "—";
}

async function fetchPaymentById(id) {
  const res = await fetch(`${API_BASE}/api/payments/vendor-customer/${id}`, {
    headers: authHeaders(),
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error ?? "Failed to load payment");
  return json.data;
}

async function deletePayment(id) {
  const res = await fetch(`${API_BASE}/api/payments/vendor-customer/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error ?? "Failed to delete payment");
}

// ─── Attachment Preview ───────────────────────────────────────────────────────
function AttachmentPreviewDialog({ url, onClose }) {
  const open = !!url;
  const isPdf = url?.toLowerCase().includes(".pdf");

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl! max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <Paperclip className="h-4 w-4 text-slate-400" />
            Attachment
          </DialogTitle>
        </DialogHeader>
        {url && (
          <>
            <div className="flex-1 min-h-0 rounded-xl bg-slate-50 border border-slate-100 overflow-auto flex items-center justify-center">
              {isPdf ? (
                <iframe
                  src={url}
                  title="Attachment preview"
                  className="w-full h-[70vh]"
                />
              ) : (
                <img
                  src={url}
                  alt="Payment attachment"
                  className="max-w-full max-h-[70vh] object-contain"
                />
              )}
            </div>
            <div className="flex justify-end pt-1">
              <a href={url} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-2">
                  <ExternalLink className="h-4 w-4" /> Open Original
                </Button>
              </a>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Detail Drawer ────────────────────────────────────────────────────────────
function PaymentDetailDrawer({ paymentId, open, onClose, onPreview }) {
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!paymentId || !open) return;
    setLoading(true);
    setError(null);
    fetchPaymentById(paymentId)
      .then(setPayment)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [paymentId, open]);

  const partyName = payment ? partyDisplayName(payment) : "—";
  const walkIn = payment ? isWalkInPayment(payment) : false;
  const saleRef = payment ? saleReference(payment.sale) : null;
  const isPdf = payment?.attachmentUrl?.toLowerCase().includes(".pdf");

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto p-4">
        <SheetHeader className="pb-4 border-b">
          <SheetTitle className="text-lg font-semibold text-slate-900">
            Payment Details
          </SheetTitle>
        </SheetHeader>

        {loading && (
          <div className="space-y-4 pt-6">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center py-16 text-rose-500 gap-2">
            <AlertCircle className="h-8 w-8" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {payment && !loading && (
          <div className="pt-6 space-y-6">
            {/* Party */}
            <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-50">
              <div
                className={cn(
                  "p-2 rounded-lg",
                  payment.partyType === "VENDOR"
                    ? "bg-violet-100"
                    : walkIn
                      ? "bg-slate-200"
                      : "bg-sky-100",
                )}
              >
                {payment.partyType === "VENDOR" ? (
                  <Building2 className="h-5 w-5 text-violet-600" />
                ) : walkIn ? (
                  <Receipt className="h-5 w-5 text-slate-500" />
                ) : (
                  <User className="h-5 w-5 text-sky-600" />
                )}
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">
                  {payment.partyType}
                  {walkIn && " · WALK-IN"}
                </p>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    walkIn ? "text-slate-500 italic" : "text-slate-800",
                  )}
                >
                  {partyName}
                </p>
                {payment.vendor?.category && (
                  <CategoryBadge category={payment.vendor.category} />
                )}
                {saleRef && (
                  <p className="text-xs text-slate-400 mt-0.5">{saleRef}</p>
                )}
              </div>
            </div>

            {/* Amount */}
            <div className="text-center py-4 border rounded-xl border-slate-100">
              <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">
                Amount
              </p>
              <p className="text-3xl font-bold text-slate-900 tabular-nums">
                SAR{" "}
                {payment.amount.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              </p>
            </div>

            {/* Details grid */}
            {/* Details grid */}
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  label: "Voucher No.", // NEW
                  value: payment.pvNo ?? "—",
                },
                {
                  label: "Method",
                  value: <MethodBadge method={payment.method} />,
                },
                {
                  label: "Date",
                  value: new Date(payment.transactionDate).toLocaleDateString(
                    "en-GB",
                    {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    },
                  ),
                },
                ...(payment.branch // NEW
                  ? [{ label: "Branch", value: payment.branch.name }]
                  : []),
                ...(payment.createdBy // NEW
                  ? [{ label: "Recorded By", value: payment.createdBy.fullName }]
                  : []),
                ...(payment.bank
                  ? [
                      { label: "Bank", value: payment.bank.bankName },
                      {
                        label: "Account No.",
                        value: payment.bank.accountNumber,
                      },
                      ...(payment.bankSlipNo // NEW
                        ? [{ label: "Bank Slip No.", value: payment.bankSlipNo }]
                        : []),
                    ]
                  : []),
                ...(payment.remarks
                  ? [{ label: "Remarks", value: payment.remarks, full: true }]
                  : []),
              ].map(({ label, value, full }, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg bg-slate-50 ${full ? "col-span-2" : ""}`}
                >
                  <p className="text-xs text-slate-400 font-medium mb-1">
                    {label}
                  </p>
                  <div className="text-sm font-medium text-slate-700">
                    {value}
                  </div>
                </div>
              ))}
            </div>

            {/* Attachment */}
            {payment.attachmentUrl && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Attachment
                </p>
                {isPdf ? (
                  <button
                    onClick={() => onPreview(payment.attachmentUrl)}
                    className="w-full flex items-center gap-3 p-3.5 rounded-xl border border-slate-100 bg-slate-50 hover:bg-slate-100 transition-colors text-left"
                  >
                    <div className="p-2 rounded-lg bg-rose-100">
                      <FileText className="h-4 w-4 text-rose-600" />
                    </div>
                    <span className="text-sm font-medium text-slate-700">
                      View PDF attachment
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={() => onPreview(payment.attachmentUrl)}
                    className="block w-full rounded-xl overflow-hidden border border-slate-100 hover:opacity-90 transition-opacity"
                  >
                    <img
                      src={payment.attachmentUrl}
                      alt="Payment attachment"
                      className="w-full h-40 object-cover"
                    />
                  </button>
                )}
              </div>
            )}

            {/* Ledger entries */}
            {payment.ledgerEntries && payment.ledgerEntries.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Ledger Entries
                </p>
                <div className="space-y-2">
                  {payment.ledgerEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between p-3 rounded-lg border border-slate-100 text-sm"
                    >
                      <span className="text-xs text-slate-400">
                        {entry.entryType}
                      </span>
                      <div className="flex gap-4">
                        {entry.debit > 0 && (
                          <span className="text-rose-600 font-medium">
                            DR {entry.debit.toLocaleString()}
                          </span>
                        )}
                        {entry.credit > 0 && (
                          <span className="text-emerald-600 font-medium">
                            CR {entry.credit.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ─── Delete Confirm Dialog ────────────────────────────────────────────────────
function DeleteConfirmDialog({ open, payment, onConfirm, onCancel, loading }) {
  const party = payment ? partyDisplayName(payment) : "this payment";
  const invoices = payment ? new Set((payment.ledgerEntries || []).filter((e) => e.saleId).map((e) => e.saleId)).size : 0;
  const isCustomer = payment?.partyType === "CUSTOMER";
  const where = payment?.method === "BANK_TRANSFER" ? (payment?.bank?.bankName || "the bank account") : "the cash account";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !loading && onCancel()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-slate-900">Delete payment</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
            <p className="text-xs text-slate-400">{payment?.pvNo || "Payment"}</p>
            <p className="text-sm font-semibold text-slate-800">{party}</p>
            {payment && (
              <p className="text-lg font-bold tabular-nums text-slate-900">
                SAR {Number(payment.amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </p>
            )}
          </div>
          <p className="text-sm text-slate-600">Deleting it reverses everything it did:</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>its ledger entries are removed</li>
            <li>
              {isCustomer ? "the customer's balance goes back up" : "the vendor's balance is restored"}, and {where} is {payment?.partyType === "VENDOR" ? "credited back" : "reduced"} by the same amount
            </li>
            {isCustomer && invoices > 0 && <li>{invoices} invoice{invoices === 1 ? "" : "s"} become unpaid / partly paid again</li>}
          </ul>
          <p className="text-xs text-slate-400">This cannot be undone.</p>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={loading}>
            {loading ? "Deleting…" : "Delete payment"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Add Payment Dialog ────────────────────────────────────────────────────────
function AddPaymentDialog({ partyType, open, onClose, onSuccess }) {
  const isVendor = partyType === "VENDOR";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl! max-h-[95vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isVendor ? "New Vendor Payment" : "New Customer Payment"}
          </DialogTitle>
        </DialogHeader>
        {open &&
          (isVendor ? (
            <VendorDepositTab onClose={onClose} onSuccess={onSuccess} />
          ) : (
            <CustomerDepositTab onClose={onClose} onSuccess={onSuccess} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

function EditSalePayment({ payment, onClose, onSuccess }) {
  const [amount, setAmount] = useState(String(payment.amount));
  const [method, setMethod] = useState(payment.method);
  const [bankId, setBankId] = useState(
    payment.bankId ?? payment.bank?.id ?? "",
  );
  const [bankSlipNo, setBankSlipNo] = useState(payment.bankSlipNo ?? "");
  const [banks, setBanks] = useState([]);
  const [date, setDate] = useState(
    payment.transactionDate ? payment.transactionDate.slice(0, 10) : "",
  );
  const [remarks, setRemarks] = useState(payment.remarks ?? "");
  const [payBranchId, setPayBranchId] = useState(payment.branchId ?? payment.branch?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_BASE}/api/banks?status=true`, { headers: authHeaders() })
      .then((r) => r.json())
      .then((json) => json.success && setBanks(json.data || []))
      .catch(() => {});
  }, []);

  const walkIn = isWalkInPayment(payment);

  const submit = async () => {
    setError("");
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0)
      return setError("Amount must be greater than 0");
    if (method === "BANK_TRANSFER" && !bankId)
      return setError("Bank is required");

    setSaving(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/payments/vendor-customer/${payment.id}`,
        {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify({
            amount: amt,
            method,
            bankId: method === "BANK_TRANSFER" ? bankId : undefined,
            bankSlipNo:
              method === "BANK_TRANSFER" ? bankSlipNo || undefined : undefined, // NEW
            remarks,
            branchId: payBranchId || undefined,
            transactionDate: date ? new Date(date).toISOString() : undefined,
          }),
        },
      );
      const json = await res.json();
      if (!json.success)
        throw new Error(json.error || "Failed to update payment");
      onSuccess?.();
    } catch (e) {
      setError(e.message || "Failed to update payment");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
        <p className="text-xs text-slate-400 mb-0.5">
          {walkIn
            ? "Walk-in Customer"
            : (payment.customer?.customerName ?? "Customer")}
        </p>
        <p className="text-sm font-medium text-slate-700">
          {saleReference(payment.sale) || "—"}
        </p>
      </div>

      {error && (
        <p className="text-xs text-red-500 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="space-y-1.5">
        <Label>Amount</Label>
        <Input
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Label>Payment Method</Label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMethod("CASH")}
            className={cn(
              "flex items-center justify-center gap-2 h-10 rounded-xl border text-sm font-medium transition-colors",
              method === "CASH"
                ? "border-transparent text-white bg-blue-600"
                : "border-slate-200 text-slate-600 hover:bg-slate-50",
            )}
          >
            <Banknote className="w-4 h-4" /> Cash
          </button>
          <button
            type="button"
            onClick={() => setMethod("BANK_TRANSFER")}
            className={cn(
              "flex items-center justify-center gap-2 h-10 rounded-xl border text-sm font-medium transition-colors",
              method === "BANK_TRANSFER"
                ? "border-transparent text-white bg-blue-600"
                : "border-slate-200 text-slate-600 hover:bg-slate-50",
            )}
          >
            <CreditCard className="w-4 h-4" /> Bank Transfer
          </button>
        </div>
      </div>

      {method === "BANK_TRANSFER" && (
        <div className="space-y-1.5">
          <Label>Bank</Label>
          <select
            value={bankId}
            onChange={(e) => setBankId(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="">Select bank...</option>
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bankName} — {b.accountNumber}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* NEW — Bank slip number */}
      {method === "BANK_TRANSFER" && (
        <div className="space-y-1.5">
          <Label>Bank Slip / Transaction No.</Label>
          <Input
            placeholder="e.g. 034421313001"
            value={bankSlipNo}
            onChange={(e) => setBankSlipNo(e.target.value)}
          />
        </div>
      )}

      <div className="space-y-1.5">
        <Label>Date</Label>
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      <PaymentBranchPicker value={payBranchId} onChange={setPayBranchId} allowDefault={false} />

      <div className="space-y-1.5">
        <Label>Remarks</Label>
        <Textarea
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          rows={2}
        />
      </div>

      <div className="flex gap-2 justify-end pt-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          onClick={submit}
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700"
        >
          {saving ? "Saving…" : "Save Changes"}
        </Button>
      </div>
    </div>
  );
}

// ─── Edit Payment Dialog ───────────────────────────────────────────────────────
// VENDOR -> EditVendorPayment. Single-sale CUSTOMER (walk-in or 1 invoice)
// -> EditSalePayment. Genuine multi-invoice CUSTOMER -> EditCustomerPayment.
function EditPaymentDialog({ payment, onClose, onSuccess }) {
  if (!payment) return null;
  if (payment.partyType === "VENDOR")
    return (
      <EditVendorPayment
        payment={payment}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
  if (isSingleSalePayment(payment))
    return (
      <EditSalePayment
        payment={payment}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
  return (
    <EditCustomerPayment
      payment={payment}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function PaymentPage() {
  // ✅ RBAC — permission flags
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("PAYMENT_CREATE");
  const canEdit = hasPermission("PAYMENT_EDIT");
  const canDelete = hasPermission("PAYMENT_DELETE");

  // arrives from the header search: ?search=PV-…&party=VENDOR|CUSTOMER
  const urlSearch = useUrlSearch();
  const urlParty = new URLSearchParams(window.location.search).get("party") === "CUSTOMER" ? "CUSTOMER" : "VENDOR";
  const [tab, setTab] = useState(urlParty);
  useEffect(() => {
    if (urlSearch) setTab(urlParty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch]);

  // Each tab is a PaymentsPanel with its own filters, paging and summary (both stay mounted so a tab keeps its filters);
  // the page only keeps the totals for the tab badges and a counter that tells the panels to reload.
  const [totals, setTotals] = useState({ VENDOR: null, CUSTOMER: null });
  const [refreshKey, setRefreshKey] = useState(0);
  const load = useCallback(() => setRefreshKey((k) => k + 1), []);

  const [editTarget, setEditTarget] = useState(null); // full payment object | null
  const [drawerPaymentId, setDrawerPaymentId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);

  // Add-payment dialog: which partyType tab triggered it ("VENDOR" | "CUSTOMER" | null)
  const [addPartyType, setAddPartyType] = useState(null);
  const addDialogOpen = addPartyType !== null;

  // ── Fix: Radix Dialog/Sheet overlays can leave `pointer-events: none`
  // stuck on <body> when they close. Re-running this after every overlay-
  // open-state change guarantees it always gets cleaned up.
  const anyOverlayOpen =
    drawerOpen || editTarget !== null || deleteTarget !== null || addDialogOpen;
  useEffect(() => {
    if (anyOverlayOpen) return;
    const timer = setTimeout(() => {
      document.body.style.pointerEvents = "";
    }, 300);
    return () => clearTimeout(timer);
  }, [anyOverlayOpen]);

  const handleView = (p) => {
    setDrawerPaymentId(p.id);
    setDrawerOpen(true);
  };

  // ✅ RBAC guard — used when passing setEditTarget down (see below)
  const handleEditRequest = (p) => {
    if (!canEdit) return;
    setEditTarget(p);
  };

  // ✅ RBAC guard — used when passing setDeleteTarget down (see below)
  const handleDeleteRequest = (p) => {
    if (!canDelete) return;
    setDeleteTarget(p);
  };

  const handleAddRequest = (partyType) => {
    if (!canCreate) return;
    setAddPartyType(partyType);
  };

  const handleDeleteConfirm = async () => {
    if (!canDelete) return; // ✅ RBAC guard
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deletePayment(deleteTarget.id);
      appToast.success("Payment deleted — balances, ledger and invoices were reversed");
      load();
      setDeleteTarget(null);
    } catch (e) {
      appToast.error(e.message || "Failed to delete the payment");
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleEditSuccess = () => {
    setEditTarget(null);
    load();
  };

  const handleAddSuccess = () => {
    setAddPartyType(null);
    load();
  };

  const editDialogTitle =
    editTarget?.partyType === "VENDOR"
      ? "Edit Vendor Payment"
      : isSingleSalePayment(editTarget)
        ? "Edit Sale Payment"
        : "Edit Customer Payment";

  const TABS = [
    { id: "VENDOR", label: "Vendor payments", sub: "Money paid out", icon: Building2, tone: "from-indigo-500 to-blue-600" },
    { id: "CUSTOMER", label: "Customer payments", sub: "Money received", icon: User, tone: "from-violet-500 to-fuchsia-600" },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto w-full space-y-6 px-4 py-6 sm:px-6">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 px-6 py-6 text-white shadow-lg">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-400/10 blur-3xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
                <SaudiRiyal className="h-6 w-6" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Payments</h1>
                <p className="mt-0.5 text-sm text-slate-300">Everything paid to vendors and received from customers</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={load}
              className="gap-2 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              data-testid="refresh"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>

          {/* tabs */}
          <div className="relative mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2" role="tablist">
            {TABS.map(({ id, label, sub, icon: Icon, tone }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  data-testid={`tab-${id}`}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition-all",
                    active ? "bg-white text-slate-900 shadow-md" : "bg-white/5 text-slate-200 ring-1 ring-white/10 hover:bg-white/10",
                  )}
                >
                  <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", tone)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-tight">{label}</span>
                    <span className={cn("block text-xs", active ? "text-slate-500" : "text-slate-400")}>{sub}</span>
                  </span>
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold tabular-nums", active ? "bg-slate-100 text-slate-700" : "bg-white/10 text-white")} data-testid={`count-${id}`}>
                    {totals[id] ?? "…"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {TABS.map(({ id }) => (
          <div key={id} className={tab === id ? "" : "hidden"} data-testid={`panel-${id}`}>
            <PaymentsPanel
              partyType={id}
              initialSearch={urlParty === id ? urlSearch : ""}
              refreshKey={refreshKey}
              onTotal={(n) => setTotals((t) => (t[id] === n ? t : { ...t, [id]: n }))}
              // ✅ RBAC — only pass the handler if permitted, so the panel can hide the matching button
              onAdd={canCreate ? () => handleAddRequest(id) : undefined}
              onView={handleView}
              onEdit={canEdit ? handleEditRequest : undefined}
              onDelete={canDelete ? handleDeleteRequest : undefined}
              onPreview={setPreviewUrl}
            />
          </div>
        ))}
      </div>
      <AddPaymentDialog
        partyType={addPartyType}
        open={addDialogOpen}
        onClose={() => setAddPartyType(null)}
        onSuccess={handleAddSuccess}
      />
      {/* ✅ RBAC — only mount edit dialog machinery if user can edit */}
      {canEdit && (
        <Dialog
          open={editTarget !== null}
          onOpenChange={(o) => !o && setEditTarget(null)}
        >
          <DialogContent className="max-w-4xl! max-h-[97vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editDialogTitle}</DialogTitle>
            </DialogHeader>
            {editTarget && (
              <EditPaymentDialog
                payment={editTarget}
                onClose={() => setEditTarget(null)}
                onSuccess={handleEditSuccess}
              />
            )}
          </DialogContent>
        </Dialog>
      )}

      {/* Detail drawer */}
      <PaymentDetailDrawer
        paymentId={drawerPaymentId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onPreview={setPreviewUrl}
      />

      {/* Attachment preview */}
      <AttachmentPreviewDialog
        url={previewUrl}
        onClose={() => setPreviewUrl(null)}
      />

      {/* ✅ RBAC — only mount delete dialog if user can delete */}
      {canDelete && (
        <DeleteConfirmDialog
          open={deleteTarget !== null}
          payment={deleteTarget}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteTarget(null)}
          loading={deleteLoading}
        />
      )}
    </div>
  );
}
