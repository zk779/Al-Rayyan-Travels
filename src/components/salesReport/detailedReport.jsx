"use client";

import React, { useState, useEffect } from "react";
import { format } from "date-fns";
import {
  MoreVertical,
  Eye,
  Edit,
  Trash2,
  Loader2,
  FileText,
  SaudiRiyal,
  Printer,
  History as HistoryIcon,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Undo2,
  Wallet,
  Receipt,
  TrendingUp,
  Filter,
  Building2,
  UserCog,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../../shadcn/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../shadcn/components/ui/table";
import { Badge } from "../../../shadcn/components/ui/badge";
import { Button } from "../../../shadcn/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../shadcn/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../../shadcn/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shadcn/components/ui/select";

// Import your reusable component
import CustomAlertDialog from "../CustomAlertDialog";
import { ExpandableSaleRow } from "../ViewSaleData";
import { formatStay, storedNights } from "../../utils/stayDates";
import { HistoryDialog } from "../SaleHistory";
import SalePayment from "../PaymentComponents/SalePayment";

import { SyncNeededBadge, SyncNeededBanner } from "./SyncNeeded";
import { useNavigate } from "react-router-dom";
import { appToast } from "../../../shadcn/components/ui/appToast";
import { useAuth } from "../../context/AuthContext"; // ✅ ADD THIS — adjust relative path if needed
import { useIsAdmin } from "../../utils/useIsAdmin";
import MoveBranchDialog from "../MoveBranchDialog";
import ChangeAgentDialog from "../ChangeAgentDialog";
import { fmtTrunc } from "../posFee";
import CopyableCell from "../copyAble";
import ExportSalesReport from "./ExportSalesReport";

const API_BASE = import.meta.env.VITE_API_BASE_URL;
const COLUMN_COUNT = 14;
const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100];
const SEARCH_BY_LABELS = {
  invoiceNumber: "invoice number",
  documentNumber: "document number",
  remarks: "remarks",
  date: "date",
};

function PaginationBar({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t mt-4">
      <div className="flex items-center gap-2 text-sm text-gray-600">
        <span>Rows per page</span>
        <Select
          value={String(pageSize)}
          onValueChange={(v) => onPageSizeChange(Number(v))}
        >
          <SelectTrigger className="w-[80px] h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZE_OPTIONS.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="text-sm text-gray-600">
        {total === 0 ? "No results" : `Showing ${from}-${to} of ${total}`}
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm px-2 whitespace-nowrap">
          Page {page} of {totalPages || 1}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export default function DetailedReportTab({
  salesData,
  searchQuery,
  searchBy,
  loading,
  hasSearched = true,
  totalSales,
  totalProfit,
  activeTab,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
  exportData,
  onEdit,
  onDelete,
}) {
  // ✅ RBAC — permission flags
  const { hasPermission } = useAuth();
  // A hotel booking is edited / deleted with HOTEL_*, an insurance policy with INSURANCE_*, a void sale with VOID_*, everything else with SALE_*
  const rowPerm = (s, action) => {
    const type = String(s?.saleType || "").toUpperCase();
    const kind = s?.status?.toUpperCase() === "VOID" ? "VOID" : type === "HOTEL" || type === "INSURANCE" ? type : "SALE";
    return hasPermission(`${kind}_${action}`);
  };
  // (the delete dialog is mounted for anyone who can delete at least one kind)
  const canDeleteSale = ["SALE_DELETE", "HOTEL_DELETE", "INSURANCE_DELETE", "VOID_DELETE"].some((x) => hasPermission(x));
  // ADMIN only: push a sale to any branch
  const isAdminUser = useIsAdmin();
  const [moveTarget, setMoveTarget] = useState(null);
  const [agentTarget, setAgentTarget] = useState(null);
  const canRecordPaymentPerm = hasPermission("PAYMENT_CREATE");

  const [rows, setRows] = useState(salesData);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);

  const [paymentSaleId, setPaymentSaleId] = useState(null);
  const token = localStorage.getItem("token");

  useEffect(() => {
    setRows(salesData);
  }, [salesData]);
  const highlightText = (text, query) => {
    if (!query || !text) return text;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");
    const parts = String(text).split(regex);

    return parts.map((part, index) =>
      regex.test(part) ? (
        <mark key={index} className="bg-yellow-200 px-1 rounded">
          {part}
        </mark>
      ) : (
        part
      ),
    );
  };

  const navigate = useNavigate();

  const handleEdit = (invoiceId, saleType, status) => {
    if (!rowPerm({ saleType, status }, "EDIT")) return; // ✅ RBAC guard
    if (!invoiceId) return;
    // Remembered by SalesReport.jsx so coming back (Back button / browser
    // back) lands at the same scroll position, not the top of the page.
    try {
      sessionStorage.setItem("salesReport:scrollY", String(window.scrollY));
    } catch {
      // sessionStorage unavailable — scroll just won't be restored
    }
    const type = String(saleType).toUpperCase();
    navigate(
      type === "HOTEL"
        ? `/edit-hotel-booking/${invoiceId}`
        : type === "INSURANCE"
          ? `/edit-insurance/${invoiceId}`
          : `/edit-services/${invoiceId}`,
    );
  };
  // Edit Refund (where "Sync now" lives) — only for someone who may edit refunds
  const canOpenRefund = isAdminUser || hasPermission("REFUND_EDIT");
  const openRefund = (refundId) => {
    if (!refundId || !canOpenRefund) return;
    try {
      sessionStorage.setItem("salesReport:scrollY", String(window.scrollY));
    } catch {
      // sessionStorage unavailable — scroll just won't be restored
    }
    navigate(`/edit-refund/${refundId}`);
  };
  const syncRows = rows.filter((r) => r.refund?.syncNeeded);
  const syncRefundCount = new Set(syncRows.map((r) => r.refund.id)).size;

  const GenerateInvoice = (id) => {
    if (!id) return;
    window.open(`/invoice-print/${id}`, "_blank");
  };

  const GenerateCustomerInvoice = (id) => {
    if (!id) return;
    window.open(`/customer-invoice/${id}`, "_blank");
  };

  const handleViewInvoice = (invoiceId) => {
    if (!invoiceId) return;
    window.open(`/view-invoice/${invoiceId}`, "_blank", "noopener,noreferrer");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (!rowPerm(deleteTarget, "DELETE")) return; // ✅ RBAC guard
    setIsDeleting(true);
    try {
      const response = await fetch(
        // a void has its own delete (it reverses the two vendor ledger entries)
        deleteTarget.status?.toUpperCase() === "VOID"
          ? `${API_BASE}/api/sales/void/${deleteTarget.id}`
          : `${API_BASE}/api/sales/sale/${deleteTarget.id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = await response.json();
      if (data.success) {
        appToast.success("Sale deleted and balances reversed successfully");

        // Remove immediately from local state — don't wait on parent refetch
        setRows((prev) => prev.filter((s) => s.id !== deleteTarget.id));
        if (expandedId === deleteTarget.id) setExpandedId(null);

        setDeleteTarget(null);
        if (onDelete) onDelete(deleteTarget.id);
      } else {
        appToast.error(data.error || "Failed to delete sale");
      }
    } catch (error) {
      console.error(error);
      appToast.error(error.response?.data?.error || "Failed to delete sale");
    } finally {
      setIsDeleting(false);
    }
  };
  const releasePointerEventsLock = () => {
    setTimeout(() => {
      document.body.style.pointerEvents = "";
    }, 0);
  };
  const handlePaymentSuccess = (data) => {
    const updatedSale = data?.sale;
    if (!updatedSale) return;

    setRows((prev) =>
      prev.map((r) =>
        r.id === updatedSale.id
          ? {
              ...r,
              paidAmount: updatedSale.paidAmount,
              paymentStatus: updatedSale.paymentStatus,
            }
          : r,
      ),
    );

    appToast.success("Payment recorded successfully");
  };

  const closePaymentDialog = () => {
    setPaymentSaleId(null);
    releasePointerEventsLock();
  };

  function truncateText(text, wordLimit) {
    if (!text) return "";
    const words = text.split(" ");
    if (words.length > wordLimit) {
      return words.slice(0, wordLimit).join(" ") + "...";
    }
    return text;
  }

  const getStatusBadge = (status) => {
    const statusMap = {
      COMPLETED: "bg-green-100 text-green-800 border-green-200",
      PAID: "bg-green-100 text-green-800 border-green-200",
      PENDING: "bg-yellow-100 text-yellow-800 border-yellow-200",
      REFUNDED: "bg-red-100 text-red-800 border-red-200",
      CANCELLED: "bg-gray-100 text-gray-800 border-gray-200",
      VOID: "bg-slate-800 text-white border-slate-800",
    };
    const className =
      statusMap[status?.toUpperCase()] ||
      "bg-gray-100 text-gray-800 border-gray-200";
    return (
      <Badge variant="outline" className={className}>
        {status || "N/A"}
      </Badge>
    );
  };

  const getPaymentStatusBadge = (status) => {
    const statusMap = {
      PAID: "bg-emerald-600 text-white hover:bg-green-600",
      DUE: "bg-red-500 text-white hover:bg-red-600",
      PARTIAL: "bg-orange-400 text-white hover:bg-orange-600",
    };
    const className =
      statusMap[status?.toUpperCase()] ||
      "bg-gray-500 text-white hover:bg-gray-600";
    return <Badge className={className}>{status || "N/A"}</Badge>;
  };

  const getPaymentMethodBadge = (method) => {
    const methodMap = {
      CASH: "bg-green-50 text-green-700 border-green-200",
      CREDIT: "bg-blue-50 text-blue-700 border-blue-200",
      BANK_TRANSFER: "bg-purple-50 text-purple-700 border-purple-200",
      POS: "bg-cyan-50 text-cyan-700 border-cyan-200",
    };
    const className =
      methodMap[method?.toUpperCase()] ||
      "bg-gray-50 text-gray-700 border-gray-200";
    return (
      <Badge variant="outline" className={className}>
        {method || "N/A"}
      </Badge>
    );
  };

  // How the refund itself was paid out — shown as a secondary badge under
  // the Payment Type badge for any sale that has an associated refund
  // (either the negative REFUNDED mirror row, or the original sale it was
  // refunded from).
  const getRefundPayoutBadge = (refund) => {
    if (!refund?.refundType) return null;

    const payoutMap = {
      CASH: {
        label: "Cash",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200",
      },
      BANK_TRANSFER: {
        label: refund.bank?.bankName
          ? `Bank - ${refund.bank.bankName}`
          : "Bank Transfer",
        className: "bg-sky-50 text-sky-700 border-sky-200",
      },
      CUSTOMER_LEDGER: {
        label: "Customer Ledger",
        className: "bg-violet-50 text-violet-700 border-violet-200",
      },
    };
    const cfg = payoutMap[refund.refundType?.toUpperCase()] || {
      label: refund.refundType,
      className: "bg-gray-50 text-gray-700 border-gray-200",
    };

    return (
      <Badge
        variant="outline"
        className={`text-[10px] flex items-center gap-1 w-fit ${cfg.className}`}
        title="How the refund was paid out"
      >
        <Undo2 className="w-3 h-3" />
        Refunded via {cfg.label}
      </Badge>
    );
  };

  if (!hasSearched) {
    return (
      <Card className="border-dashed border-gray-200">
        <CardContent className="py-16 flex flex-col items-center text-center gap-2">
          <div className="p-3 rounded-full bg-indigo-50">
            <Filter className="h-5 w-5 text-indigo-500" />
          </div>
          <p className="text-sm font-medium text-gray-700">
            Pick a date range and hit Search to see sales transactions
          </p>
          <p className="text-xs text-gray-400 max-w-sm">
            Or toggle "All time" for everything regardless of date — or just
            type an invoice, document number, or remark to search across all
            dates directly.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="py-20">
          <div className="flex flex-col items-center justify-center gap-4">
            <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
            <p className="text-gray-600 font-medium">Loading sales data...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Transaction Details</CardTitle>
          <CardDescription>
            Complete list of all sales transactions
            {searchQuery && (
              <span className="ml-2 text-blue-600">
                • Showing {total ?? rows.length} results for "{searchQuery}"
                {searchBy && searchBy !== "all" && SEARCH_BY_LABELS[searchBy]
                  ? ` (highlighting matches in ${SEARCH_BY_LABELS[searchBy]})`
                  : ""}
              </span>
            )}
          </CardDescription>
          <div className="flex flex-wrap gap-3 pt-2 justify-between">
            {rows.length > 0 && (
              <div className="flex flex-wrap gap-3 pt-2">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-sm font-medium">
                  <Receipt className="h-4 w-4" /> {total ?? rows.length}{" "}
                  Transactions
                </div>
                <div className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 text-sm font-medium">
                  <SaudiRiyal size={14} /> {Number(totalSales || 0).toFixed(2)}{" "}
                  Total Sell
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-sm font-medium">
                  <TrendingUp className="h-4 w-4" />{" "}
                  {Number(totalProfit || 0).toFixed(2)} Total Profit
                </div>
              </div>
            )}
            <ExportSalesReport
              sales={salesData}
              allSales={exportData}
              disabled={activeTab !== "detailed" || !(exportData?.length || salesData.length)}
              activeTab={activeTab}
            />
          </div>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-600 font-medium">
                {searchQuery
                  ? `No transactions found for "${searchQuery}"`
                  : "No transactions found"}
              </p>
              <p className="text-gray-400 text-sm mt-2">
                Try adjusting your filters
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <SyncNeededBanner count={syncRefundCount} onShow={canOpenRefund ? () => openRefund(syncRows[0]?.refund.id) : undefined} />
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50">
                    <TableHead className="font-semibold">Date</TableHead>
                    <TableHead className="font-semibold">Invoice #</TableHead>
                    <TableHead className="font-semibold">Airline</TableHead>
                    <TableHead className="font-semibold">Document #</TableHead>
                    <TableHead className="font-semibold">Vendor</TableHead>
                    <TableHead className="font-semibold">Customer</TableHead>
                    <TableHead className="font-semibold">Agent</TableHead>
                    <TableHead className="font-semibold">
                      Payment Type
                    </TableHead>
                    <TableHead className="font-semibold">Pay Status</TableHead>
                    <TableHead className="font-semibold text-right">
                      Sell Price
                    </TableHead>
                    <TableHead className="font-semibold">Status</TableHead>
                    <TableHead className="font-semibold">Remarks</TableHead>
                    <TableHead className="font-semibold text-center">
                      Actions
                    </TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((sale) => {
                    const isRefunded =
                      sale.status?.toUpperCase() === "REFUNDED";
                    const hasRefundOnOriginal = !isRefunded && !!sale.refund;
                    // A void is only between us and the vendor — no customer, no payment
                    const isVoid = sale.status?.toUpperCase() === "VOID";
                    const canRecordPayment =
                      canRecordPaymentPerm && // ✅ RBAC
                      !isRefunded &&
                      ["DUE", "PARTIAL"].includes(
                        sale.paymentStatus?.toUpperCase(),
                      );
                    // The row already carries every field the expanded
                    // detail view needs — just group the invoice-ish bits.
                    const invoice = {
                      id: sale.invoiceId,
                      invoiceNo: sale.invoiceNo,
                      saleDate: sale.saleDate,
                      createdAt: sale.createdAt,
                      createdByName: sale.createdByName,
                    };
                    const fullSale = sale;

                    return (
                      <ExpandableSaleRow
                        key={sale.id}
                        invoice={invoice}
                        sale={fullSale}
                        colSpan={COLUMN_COUNT}
                        rowClassName="hover:bg-gray-50"
                        expanded={expandedId === sale.id}
                        onToggle={() =>
                          setExpandedId((prev) =>
                            prev === sale.id ? null : sale.id,
                          )
                        }
                        renderRow={(expanded) => (
                          <>
                            <TableCell className="whitespace-nowrap">
                              {sale.date
                                ? highlightText(
                                    format(new Date(sale.date), "MMM dd, yyyy"),
                                    searchQuery,
                                  )
                                : "N/A"}
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              {highlightText(sale.invoiceNo, searchQuery)}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="secondary"
                                className={
                                  sale.saleType === "HOTEL"
                                    ? "bg-teal-50 text-teal-700"
                                    : sale.saleType === "INSURANCE"
                                      ? "bg-sky-50 text-sky-700"
                                      : "bg-blue-50 text-blue-700"
                                }
                                title={
                                  sale.saleType === "HOTEL" || sale.saleType === "INSURANCE"
                                    ? [sale.hotelName, sale.airlineName].filter(Boolean).join(" · ")
                                    : undefined
                                }
                              >
                                {sale.saleType === "HOTEL"
                                  ? sale.airlineName || "Hotel"
                                  : sale.saleType === "INSURANCE"
                                    ? sale.airlineName || "Insurance"
                                    : sale.airlineCode}
                              </Badge>
                              {(sale.saleType === "HOTEL" || sale.saleType === "INSURANCE") && (
                                <div className="mt-1 text-[10px] leading-tight text-slate-500 whitespace-nowrap">
                                  {sale.hotelName && (
                                    <div className="max-w-[150px] truncate font-medium text-slate-600" title={sale.hotelName}>
                                      {sale.hotelName}
                                    </div>
                                  )}
                                  {sale.checkInDate && sale.checkOutDate
                                    ? `${formatStay(sale.checkInDate, "dd MMM")} → ${formatStay(sale.checkOutDate, "dd MMM yy")} · ${storedNights(sale.checkInDate, sale.checkOutDate)}${sale.saleType === "INSURANCE" ? "D" : "N"}`
                                    : null}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              <CopyableCell value={sale.documentNo}>
                                {highlightText(sale.documentNo, searchQuery)}
                              </CopyableCell>
                            </TableCell>
                            <TableCell
                              className="max-w-[140px] truncate"
                              title={sale.vendorName}
                            >
                              {sale.vendorName || "-"}
                            </TableCell>
                            <TableCell
                              className={`max-w-[140px] truncate ${isVoid ? "text-slate-400" : sale.customerName ? "text-blue-600" : "text-emerald-600"}`}
                              title={sale.customerName}
                            >
                              {isVoid
                                ? "Vendor only"
                                : sale.customerName
                                  ? sale.customerName
                                  : "Walkin Customer"}
                            </TableCell>
                            <TableCell
                              className="max-w-[120px] truncate"
                              title={sale.createdByName}
                            >
                              {sale.createdByName}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                {isVoid ? <span className="text-xs text-slate-400">—</span> : getPaymentMethodBadge(sale.paymentType)}
                                {getRefundPayoutBadge(sale.refund)}
                              </div>
                            </TableCell>
                            <TableCell>
                              {isVoid ? <span className="text-xs text-slate-400">—</span> : getPaymentStatusBadge(sale.paymentStatus)}
                            </TableCell>
                            <TableCell
                              className={`text-right font-semibold ${isRefunded ? "text-red-600" : ""}`}
                            >
                              <div className="flex items-center justify-end gap-1">
                                <SaudiRiyal size={15} />
                                {isRefunded
                                  ? `-${sale.refund?.netRefundToCustomer?.toFixed(2) || "0.00"}`
                                  : sale.sellPrice != null ? fmtTrunc(sale.sellPrice) : "0.00"}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                {getStatusBadge(sale.status)}
                                {sale.refund?.syncNeeded && (
                                  <SyncNeededBadge
                                    refundId={sale.refund.id}
                                    changes={sale.refund.syncChanges}
                                    onOpen={openRefund}
                                    canOpen={canOpenRefund}
                                  />
                                )}
                                {hasRefundOnOriginal && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] text-violet-600 bg-violet-50 border-violet-200 flex items-center gap-1 w-fit"
                                  >
                                    <Undo2 className="w-3 h-3" />
                                    Partially refunded
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="max-w-[150px]">
                              {!isRefunded && (
                                <div className="truncate" title={sale.remarks}>
                                  {highlightText(
                                    truncateText(sale.remarks || "", 3),
                                    searchQuery,
                                  )}
                                </div>
                              )}
                            </TableCell>
                            {/* stopPropagation so opening the dropdown doesn't also toggle the row */}
                            <TableCell
                              className="text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0"
                                  >
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuSeparator />
                                  {/* ✅ RBAC — Edit Invoice needs SALE_EDIT (first, with a separator under it) */}
                                  {/* a refunded sale can only be changed by an admin */}
                                  {!isRefunded && rowPerm(sale, "EDIT") && (!hasRefundOnOriginal || isAdminUser) && (
                                    <>
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleEdit(sale.invoiceId, sale.saleType, sale.status)
                                        }
                                      >
                                        <Edit className="mr-2 h-4 w-4" />
                                        Edit Invoice
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                    </>
                                  )}
                                  {/* ✅ View Invoice/History always visible — page access already implies SALE_READ */}
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleViewInvoice(invoice.id)
                                    }
                                  >
                                    <Eye className="mr-2 h-4 w-4" />
                                    View Invoice
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => setHistoryTarget(sale.id)}
                                  >
                                    <HistoryIcon className="mr-2 h-4 w-4" />
                                    View History
                                  </DropdownMenuItem>
                                  {/* ADMIN only — move this invoice (and every sale on it) to another branch */}
                                  {isAdminUser && (
                                    <DropdownMenuItem
                                      onClick={() => setMoveTarget(sale)}
                                    >
                                      <Building2 className="mr-2 h-4 w-4" />
                                      Move to Branch
                                    </DropdownMenuItem>
                                  )}
                                  {/* ADMIN only — change the agent (the user who created it) of this invoice */}
                                  {isAdminUser && (
                                    <DropdownMenuItem
                                      onClick={() => setAgentTarget(sale)}
                                    >
                                      <UserCog className="mr-2 h-4 w-4" />
                                      Change Agent
                                    </DropdownMenuItem>
                                  )}
                                  {/* ✅ RBAC — Record Payment needs PAYMENT_CREATE (already folded into canRecordPayment) */}
                                  {canRecordPayment && (
                                    <DropdownMenuItem
                                      onClick={() => setPaymentSaleId(sale.id)}
                                    >
                                      <Wallet className="mr-2 h-4 w-4" />
                                      Record Payment
                                    </DropdownMenuItem>
                                  )}
                                  {!isRefunded && (
                                    <>
                                      {/* ✅ RBAC — Delete Sale needs SALE_DELETE */}
                                      {rowPerm(sale, "DELETE") && (
                                        <>
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem
                                            onClick={() =>
                                              setDeleteTarget(sale)
                                            }
                                            className="text-red-600 focus:text-red-600 focus:bg-red-50"
                                          >
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Delete Sale
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => GenerateInvoice(sale.id)}
                                  >
                                    <Printer className="mr-2 h-4 w-4" />
                                    Generate Invoice
                                  </DropdownMenuItem>
                                  {!isVoid && (
                                    <DropdownMenuItem
                                      onClick={() =>
                                        GenerateCustomerInvoice(sale.id)
                                      }
                                    >
                                      <Printer className="mr-2 h-4 w-4" />
                                      Customer Invoice
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                            <TableCell className="w-8 text-center">
                              <span className="text-gray-400">
                                {expanded ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </span>
                            </TableCell>
                          </>
                        )}
                      />
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {typeof total === "number" && (
            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={total}
              totalPages={totalPages}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
            />
          )}
        </CardContent>
      </Card>

      {/* ✅ RBAC — only mount delete dialog if user can delete */}
      {canDeleteSale && (
        <CustomAlertDialog
          open={!!deleteTarget}
          onOpenChange={() => setDeleteTarget(null)}
          title="Delete Sale & Reverse Ledger?"
          description={
            deleteTarget?.status?.toUpperCase() === "VOID"
              ? `Are you sure you want to delete this void? This will:

        - Permanently remove document ${deleteTarget?.documentNo}.
        - Reverse its two entries (credit and debit) on the vendor's ledger.
        - Delete the invoice with it.`
              : `Are you sure you want to delete this specific sale? This will:

        - Permanently remove document ${deleteTarget?.documentNo}.
        - Reverse ${deleteTarget?.sellPrice} SAR from the customer's balance.
        - Reverse ${deleteTarget?.netPrice} SAR from the vendor's ledger.
        - Automatically update the parent invoice totals.`
          }
          onConfirm={handleConfirmDelete}
          loading={isDeleting}
          variant="danger"
          confirmText="Delete & Reverse"
        />
      )}

      {isAdminUser && (
        <MoveBranchDialog
          sale={moveTarget}
          open={!!moveTarget}
          onOpenChange={(v) => {
            if (!v) {
              setMoveTarget(null);
              releasePointerEventsLock();
            }
          }}
          onMoved={(moved) =>
            // every row of that invoice now shows the new branch
            setRows((prev) =>
              prev.map((r) =>
                r.invoiceId === moveTarget?.invoiceId
                  ? { ...r, branchId: moved.branchId, branchName: moved.branchName, branchCode: moved.branchCode }
                  : r,
              ),
            )
          }
        />
      )}

      {isAdminUser && (
        <ChangeAgentDialog
          sale={agentTarget}
          open={!!agentTarget}
          onOpenChange={(v) => {
            if (!v) {
              setAgentTarget(null);
              releasePointerEventsLock();
            }
          }}
          onChanged={(changed) =>
            // every row of that invoice now shows the new agent
            setRows((prev) =>
              prev.map((r) =>
                r.invoiceId === agentTarget?.invoiceId
                  ? { ...r, createdById: changed.agentId, createdByName: changed.agentName, createdByEmail: changed.agentEmail }
                  : r,
              ),
            )
          }
        />
      )}

      <HistoryDialog
        saleId={historyTarget}
        open={!!historyTarget}
        onOpenChange={(v) => {
          if (!v) {
            setHistoryTarget(null);

            releasePointerEventsLock();
          }
        }}
      />
      {/* ✅ RBAC — only mount payment dialog if user can create payments */}
      {canRecordPaymentPerm && (
        <Dialog
          open={!!paymentSaleId}
          onOpenChange={(v) => {
            if (!v) closePaymentDialog();
          }}
        >
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Record Payment</DialogTitle>
            </DialogHeader>
            {paymentSaleId && (
              <SalePayment
                key={paymentSaleId}
                saleId={paymentSaleId}
                onClose={closePaymentDialog}
                onSuccess={handlePaymentSuccess}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
