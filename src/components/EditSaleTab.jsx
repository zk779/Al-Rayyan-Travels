"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import Select from "react-select";
import {
  Trash2,
  Receipt,
  Calculator,
  Route,
  SaudiRiyal,
  Save,
  CalendarIcon,
  Banknote,
  Building2,
  Terminal,
  CreditCard,
  Sparkles,
  Undo2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "../../shadcn/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../shadcn/components/ui/card";
import { Input } from "../../shadcn/components/ui/input";
import { Label } from "../../shadcn/components/ui/label";
import { Calendar } from "../../shadcn/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../shadcn/components/ui/popover";
import { format } from "date-fns";
import ManageDestinationsDialog from "./ManageDestinationsDialog";
import EditPaymentDialog from "./EditPaymentDialog";
import { appToast } from "../../shadcn/components/ui/appToast";
import { useAuth } from "../context/AuthContext";
import { computePaymentBreakdown } from "./paymentBreakdown";
import BranchPicker from "./BranchPicker";
import AgentPicker from "./AgentPicker";
import AmountInput from "./AmountInput";
import { fmtTrunc } from "./posFee";
import { useIsAdmin } from "../utils/useIsAdmin";
import VendorNetFields from "./VendorNetFields";
import { usePosBranchScope, scopePosOptions, posIdsInUse } from "../utils/posBranch";
import TotalVatField from "./TotalVatField";
import DestinationsField from "./DestinationsField";
import {
  applyVendorParts,
  isVendorPart,
  vendorChargesPayload,
  withVendorParts,
} from "./vendorCharges";
import { HOTEL_ICAO } from "../utils/hotelText";

const API_BASE = import.meta.env.VITE_API_BASE_URL;

/* ─── Pure helpers ───────────────────────────────────────── */
const detectRouteType = (destinations) => {
  if (!destinations?.length) return "";
  const hasKSA = destinations.some((d) => d.airport?.country === "SA");
  const hasNonKSA = destinations.some((d) => d.airport?.country !== "SA");
  if (hasKSA && !hasNonKSA) return "DOMESTIC";
  if (hasKSA && hasNonKSA) return "MIXED";
  return "ZERO_VAT";
};

const calcVAT = (profit) => {
  const p = Number(profit) || 0;
  return p > 0 ? (p * 0.15).toFixed(2) : "0.00";
};
const calcProfit = (net, sell) => fmtTrunc(Number(sell || 0) - Number(net || 0));

const isOriginKSA = (destinations = []) =>
  destinations[0]?.airport?.country === "SA";

// PAX VAT (domestic) is 15% ON TOP of the basic fare, so a route change also changes the net price.
const applyRouteEffects = (item, routeType) => {
  const updated = { ...item, routeType };
  if (routeType !== "ZERO_VAT") updated.miscCharges = ""; // (legacy MISC, no longer typed)
  Object.assign(updated, applyVendorParts(updated, null, null));
  // VAT 15% always applies, regardless of route type.
  updated.vatAmount = calcVAT(Number(updated.sellPrice || 0) - Number(updated.netPrice || 0));
  return updated;
};

const compactSelectStyles = {
  control: (b) => ({
    ...b,
    minHeight: 32,
    height: 32,
    boxShadow: "none",
    fontSize: "13px",
  }),
  valueContainer: (b) => ({ ...b, height: 32, padding: "0 6px" }),
  input: (b) => ({ ...b, margin: 0, padding: 0 }),
  indicatorsContainer: (b) => ({ ...b, height: 32 }),
  menuPortal: (b) => ({ ...b, zIndex: 9999 }),
};

const routeTypeOptions = [
  { value: "DOMESTIC", label: "Domestic (KSA Only)" },
  { value: "MIXED", label: "External International (Mixed)" },
  { value: "Internal", label: "Internal International (Mixed)" },
  { value: "ZERO_VAT", label: "Zero VAT Route (Non-KSA)" },
];

/* ─── Component ──────────────────────────────────────────── */
export default function EditSalesTab({ saleId }) {
  const [uiSales, setUiSales] = useState([]);
  const [saleDate, setSaleDate] = useState(null);
  const [invoiceNo, setInvoiceNo] = useState("");
  // ADMIN only: change which branch the invoice belongs to
  const isAdminUser = useIsAdmin();
  const [branchId, setBranchId] = useState("");
  const [originalBranchId, setOriginalBranchId] = useState("");
  // ADMIN only: change the agent (the user who created the invoice)
  const [agentId, setAgentId] = useState("");
  const [originalAgentId, setOriginalAgentId] = useState("");
  const [fetching, setFetching] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [destinationDialog, setDestinationDialog] = useState({
    open: false,
    saleId: null,
  });

  const [airlines, setAirlines] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [banks, setBanks] = useState([]);

  const { token } = useAuth();
  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    }),
    [token],
  );

  /* ── Fetch sale ── */
  useEffect(() => {
    if (!saleId || !token) return;
    const controller = new AbortController();

    (async () => {
      try {
        setFetching(true);
        const res = await fetch(`${API_BASE}/api/sales/${saleId}`, {
          headers,
          signal: controller.signal,
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Failed to fetch sale");

        const inv = body.data;
        setInvoiceNo(inv.invoiceNo || "");
        setBranchId(inv.branch?.id || inv.branchId || "");
        setOriginalBranchId(inv.branch?.id || inv.branchId || "");
        setAgentId(inv.createdById || inv.user?.id || "");
        setOriginalAgentId(inv.createdById || inv.user?.id || "");
        if (inv.saleDate) setSaleDate(new Date(inv.saleDate));
        setUiSales((inv.sales || []).map((s) => withVendorParts({ ...s })));
      } catch (err) {
        if (err.name !== "AbortError") setFetchError(err.message);
      } finally {
        setFetching(false);
      }
    })();

    return () => controller.abort();
  }, [saleId, token]);

  /* ── Master data ── */
  useEffect(() => {
    fetch(`${API_BASE}/api/airlines`, { headers })
      .then((r) => r.json())
      .then((j) => setAirlines(j.data || []));
    fetch(`${API_BASE}/api/vendors`, { headers })
      .then((r) => r.json())
      .then((j) => setVendors(j.data || []));
    fetch(`${API_BASE}/api/customers?isActive=true`, { headers })
      .then((r) => r.json())
      .then((j) => setCustomers(j.data || []));
    fetch(`${API_BASE}/api/banks?isActive=true`, { headers })
      .then((r) => r.json())
      .then((j) => setBanks(j.data || []));
  }, [headers]);

  /* ── Destination search ── */
  const loadDestinationOptions = useCallback(
    (inputValue) => {
      if (!inputValue || inputValue.length < 2) return Promise.resolve([]);
      return fetch(
        `${API_BASE}/api/destinations/search?q=${encodeURIComponent(inputValue)}&limit=20`,
        { headers },
      )
        .then((r) => r.json())
        .then((j) =>
          j.success && j.data
            ? j.data.map((a) => ({
                value: a.iata,
                label: `${a.iata} - ${a.city}, ${a.country}`,
                airport: a,
              }))
            : [],
        )
        .catch(() => []);
    },
    [headers],
  );

  /* ── Options ── */
  const vendorMap = useMemo(
    () => Object.fromEntries(vendors.map((v) => [v.id, v])),
    [vendors],
  );
  const airlineOptions = airlines
    .filter((a) => !HOTEL_ICAO.has(a.icao_code))
    .map((a) => ({
      value: a.id,
      label: `${a.airlineCode} - ${a.iataName}`,
    }));
  const vendorOptions = vendors.map((v) => ({
    value: v.id,
    label: v.vendorName,
  }));
  const customerOptions = customers.map((c) => ({
    value: c.id,
    label: c.customerName,
    customerType: c.customerType,
  }));
  const bankOptions = banks.map((b) => ({
    value: b.id,
    label: `${b.bankName} — ${b.accountNumber}`,
  }));
  const allPosOptions = banks.flatMap((b) =>
    (b.posMachines || [])
      .filter((p) => p.isActive)
      .map((p) => ({
        value: p.id,
        label: `${b.bankName} — ${p.terminalId || p.providerName || "POS"}`,
        bankId: b.id,
        bankName: b.bankName,
        branchId: p.branchId || p.branch?.id || null,
        commissionTypes: p.commissionTypes || [],
      })),
  );
  // A POS is set up for one branch: an admin sees them all, everyone else only their own branch's
  // (plus any terminal the sale being edited was already paid with)
  const posScope = usePosBranchScope();
  const posOptions = scopePosOptions(allPosOptions, posScope, posIdsInUse(uiSales));

  /* ── Update sale row ── */
  const updateSale = (id, fieldArg, valueArg) => {
    // Net and Vendor charges are typed separately; the row's netPrice is their sum
    // (plus the 15% VAT on the charges) and goes through the same checks as before.
    let field = fieldArg;
    let value = valueArg;
    let parts = null;
    if (isVendorPart(fieldArg)) {
      parts = applyVendorParts(
        uiSales.find((s) => s.id === id) || {},
        fieldArg,
        valueArg,
      );
      field = "netPrice";
      value = parts.netPrice;
    }

    // Vendor balance guard for netPrice
    if (field === "netPrice") {
      const item = uiSales.find((s) => s.id === id);
      const vendor = vendorMap[item?.vendorId];
      const newNet = Number(value || 0);
      if (vendor && String(vendor.category).toUpperCase() === "CREDIT") {
        const effectiveBalance =
          Number(vendor.account?.balance || 0) + Number(item.netPrice || 0);
        if (newNet > effectiveBalance) {
          appToast.warning(
            "Low Vendor Balance",
            `Insufficient balance.\n\nLimit: ${effectiveBalance}\nEntered: ${newNet}`,
          );
          return;
        }
      }
    }

    setUiSales((prev) =>
      prev.map((orig) => {
        if (orig.id !== id) return orig;
        const item = parts ? { ...orig, ...parts } : orig;

        // Payment dialog result: { paymentType, paymentMeta, customerId, bankId, paidAmount, paxName }
        // Payment dialog result: { paymentType, paymentMeta, customerId, bankId, paidAmount, paxName }
        if (field === "payment") {
          const merged = { ...item, ...value };
          // PARTIAL now sends its own combined sellPrice (both legs) — use it
          // directly instead of mirroring paidAmount, which only reflects the
          // cash/bank portion when a CREDIT leg is involved.
          if (value?.sellPrice !== undefined) {
            merged.sellPrice = value.sellPrice;
          } else if (value?.paidAmount !== undefined) {
            merged.sellPrice = value.paidAmount;
          }
          // Tabby/Tamara: the amount EditPaymentDialog returns is the merchant's
          // net settlement after fees, not money actually collected from the
          // customer up front — so don't carry it into Paid. Sell price still
          // gets updated as usual above; Paid stays 0 for Tabby/Tamara sales.
          const meta = value?.paymentMeta;
          const isTabbyOrTamara =
            meta?.orderAmount != null ||
            meta?.aOrderAmount != null ||
            meta?.bOrderAmount != null;
          if (isTabbyOrTamara) {
            merged.paidAmount = 0;
          }
          return merged;
        }

        if (field === "paidAmount") {
          return {
            ...item,
            paidAmount: Math.min(
              Number(value || 0),
              Number(item.sellPrice || 0),
            ),
          };
        }

        if (field === "destinations") {
          return applyRouteEffects(
            { ...item, destinations: value },
            detectRouteType(value),
          );
        }

        if (field === "netPrice" || field === "sellPrice") {
          const updated = { ...item, [field]: value };
          const profit =
            Number(updated.sellPrice || 0) - Number(updated.netPrice || 0);
          // VAT 15% always applies, regardless of route type.
          updated.vatAmount = calcVAT(profit);
          return updated;
        }

        return { ...item, [field]: value };
      }),
    );
  };

  const removeSale = (id) =>
    setUiSales((prev) => prev.filter((s) => s.id !== id));

  const removeDestination = (saleId, destValue) =>
    setUiSales((prev) =>
      prev.map((item) => {
        if (item.id !== saleId) return item;
        const newDests = item.destinations.filter((d) => d.value !== destValue);
        return applyRouteEffects(
          { ...item, destinations: newDests },
          detectRouteType(newDests),
        );
      }),
    );

  /* ── Totals ── */
  const totals = uiSales.reduce(
    (acc, s) => {
      const net = Number(s.netPrice) || 0;
      const sell = Number(s.sellPrice) || 0;
      const vat = Number(s.vatAmount) || 0;
      return {
        net: acc.net + net,
        sell: acc.sell + sell,
        profit: acc.profit + (sell - net),
        vat: acc.vat + vat,
        paxVat: acc.paxVat + (Number(s.paxVat) || 0),
        discount: acc.discount + (Number(s.discount) || 0),
      };
    },
    { net: 0, sell: 0, profit: 0, vat: 0, paxVat: 0, discount: 0 },
  );

  /* ── Payment method breakdown (Cash / Bank Transfer / Credit) ──
     Prefers whatever was just re-picked via EditPaymentDialog this session;
     falls back to the server's resolved paymentSummary for untouched rows. */
  const { totals: paymentTotals, tabbyRows } = useMemo(
    () => computePaymentBreakdown(uiSales, customerOptions),
    [uiSales, customerOptions],
  );

  /* ── Submit ── */
  const handleSubmit = async () => {
    if (!uiSales.length) {
      appToast.warning("No Changes", "There are no sales to update.");
      return;
    }

    for (const s of uiSales) {
      if (
        !s.airlineId ||
        !s.vendorId ||
        !s.documentNo ||
        !s.netPrice ||
        !s.sellPrice ||
        !s.paymentType
      ) {
        appToast.error(
          "Missing Information",
          "Please fill all required fields (Airline, Vendor, Document No, Net, Sell, Payment)",
        );
        return;
      }
      if (String(s.paymentType).toUpperCase() === "CREDIT" && !s.customerId) {
        appToast.error(
          "Customer Required",
          "Customer is required for CREDIT payment type",
        );
        return;
      }
      if (
        String(s.paymentType).toUpperCase() === "BANK_TRANSFER" &&
        !s.bankId
      ) {
        appToast.error(
          "Bank Required",
          "Bank account is required for BANK_TRANSFER payment type",
        );
        return;
      }
      if (String(s.paymentType).toUpperCase() === "POS" && !s.posId) {
        appToast.error(
          "POS Machine Required",
          "Please select a POS machine and card type for POS payment",
        );
        return;
      }
    }

    const payload = {
      invoiceNo,
      saleDate: saleDate ? saleDate.toISOString() : null,
      ...(isAdminUser && branchId && branchId !== originalBranchId
        ? { branchId }
        : {}),
      ...(isAdminUser && agentId && agentId !== originalAgentId
        ? { agentId }
        : {}),
      sales: uiSales.map((s) => ({
        id: s.id,
        airlineId: s.airlineId,
        vendorId: s.vendorId,
        customerId: s.customerId || null,
        bankId: s.bankId || null,
        posId: s.posId || null,
        posCardType: s.posCardType || null,
        posCommissionRate: s.posCommissionRate ?? null,
        posOrderAmount: s.posOrderAmount ?? null,
        posFee: s.posFee ?? null,
        posFeeVat: s.posFeeVat ?? null,
        documentNo: s.documentNo,
        pnr: s.pnr || null,
        routeType: s.routeType || null,
        tripType: s.tripType || "ONE_WAY",
        departureDate: s.departureDate || null,
        returnDate: s.returnDate || null,
        paxName: s.paxName || null,
        destinations: s.destinations || [],
        netPrice: Number(s.netPrice),
        ...vendorChargesPayload(s),
        sellPrice: Number(s.sellPrice),
        vatAmount: Number(s.vatAmount || 0),
        paxVat: Number(s.paxVat || 0),
        miscCharges: Number(s.miscCharges || 0),
        paidAmount: Number(s.paidAmount || 0),
        paymentType: s.paymentType,
        paymentLegs:
          s.paymentMeta?.type === "PARTIAL"
            ? [
                {
                  method: s.paymentMeta.aMethod,
                  amount: Number(s.paymentMeta.aAmount),
                  bankId: s.paymentMeta.aBankId || null,
                  customerId: s.paymentMeta.aCustomerId || null,
                  posId: s.paymentMeta.aPosId || null,
                  posCardType: s.paymentMeta.aPosCardType || null,
                  posCommissionRate: s.paymentMeta.aPosCommissionRate ?? null,
                  ...(s.paymentMeta.aPosFee != null
                    ? { posOrderAmount: Number(s.paymentMeta.aPosOrderAmount), posFee: s.paymentMeta.aPosFee, posFeeVat: s.paymentMeta.aPosFeeVat }
                    : {}),
                },
                {
                  method: s.paymentMeta.bMethod,
                  amount: Number(s.paymentMeta.bAmount),
                  bankId: s.paymentMeta.bBankId || null,
                  customerId: s.paymentMeta.bCustomerId || null,
                  posId: s.paymentMeta.bPosId || null,
                  posCardType: s.paymentMeta.bPosCardType || null,
                  posCommissionRate: s.paymentMeta.bPosCommissionRate ?? null,
                  ...(s.paymentMeta.bPosFee != null
                    ? { posOrderAmount: Number(s.paymentMeta.bPosOrderAmount), posFee: s.paymentMeta.bPosFee, posFeeVat: s.paymentMeta.bPosFeeVat }
                    : {}),
                },
              ]
            : String(s.paymentType).toUpperCase() === "PARTIAL" &&
                Array.isArray(s.payments) &&
                s.payments.length > 0
              ? s.payments.map((leg) => ({
                  method: leg.method,
                  amount: Number(leg.amount),
                  bankId: leg.bank?.id || leg.bankId || null,
                  customerId: leg.customer?.id || leg.customerId || null,
                  posId: leg.pos?.id || leg.posId || null,
                  posCardType: leg.posCardType || null,
                  posCommissionRate: leg.posCommissionRate ?? null,
                  posOrderAmount: leg.posOrderAmount ?? null,
                  posFee: leg.posFee ?? null,
                  posFeeVat: leg.posFeeVat ?? null,
                }))
              : null,
        remarks: s.remarks || null,
      })),
    };

    try {
      setLoading(true);
      await appToast.promise(
        fetch(`${API_BASE}/api/sales/${saleId}`, {
          method: "PUT",
          headers,
          body: JSON.stringify(payload),
        }).then(async (res) => {
          const d = await res.json();
          if (!res.ok) throw new Error(d.error || "Failed to update");
          return d;
        }),
        {
          loading: "Updating sales record...",
          success: "Sales updated successfully!",
          error: (err) => err.message || "Failed to update sales",
        },
      );
      // an admin changed a sale that was already refunded: its refund is now out of date until it is synced
      if (uiSales.some((x) => x.isRefundedOriginal)) {
        appToast.info(
          "Refund needs a sync",
          "A refunded sale was changed. Open its refund (Sales Report \u2192 Refunds) and press Sync now.",
        );
      }
    } catch (err) {
      console.error("Update Error:", err);
    } finally {
      setLoading(false);
    }
  };

  /* ── Destination dialog ── */
  const currentSaleForDialog = uiSales.find(
    (s) => s.id === destinationDialog.saleId,
  );

  /* ── Loading / error ── */
  if (fetching) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-6 w-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-3" />
        <span className="text-slate-500 text-sm">Loading sale data...</span>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3">
        <p className="text-red-500 text-sm font-medium">
          Failed to load sale: {fetchError}
        </p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    );
  }

  /* ─── Render ──────────────────────────────────────────── */
  return (
    <div className="space-y-4">
      {/* Invoice header */}
      <Card className="bg-slate-50 mb-2">
        <CardContent className="py-3">
          <div
            className={`grid grid-cols-1 gap-4 ${isAdminUser ? "md:grid-cols-3" : "md:grid-cols-2"}`}
          >
            <div className="space-y-2">
              <Label className="text-sm font-medium text-gray-700">
                Invoice Number
              </Label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10">
                  <Receipt className="h-4 w-4 text-indigo-500" />
                </div>
                <Input
                  value={invoiceNo}
                  readOnly
                  className="pl-10 pr-16 font-mono text-sm font-semibold bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-200 text-indigo-900 cursor-not-allowed"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-100 text-indigo-800">
                    Saved
                  </span>
                </div>
              </div>
              <p className="text-xs text-gray-500">
                Original invoice number for this transaction
              </p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-gray-700">
                Transaction Date
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal h-10"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4 text-gray-500" />
                    {saleDate ? format(saleDate, "PPP") : "Select date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={saleDate}
                    onSelect={(d) => {
                      if (!d) return;
                      // The calendar returns the picked day at local midnight (time
                      // stripped). Stored as-is, toISOString() shifts it by the
                      // timezone offset, producing a wrong time. Keep the picked
                      // date, but re-stamp it with the CURRENT time.
                      const now = new Date();
                      const merged = new Date(d);
                      merged.setHours(
                        now.getHours(),
                        now.getMinutes(),
                        now.getSeconds(),
                        now.getMilliseconds(),
                      );
                      setSaleDate(merged);
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              <p className="text-xs text-gray-500">
                Date when this invoice was originally created
              </p>
            </div>
            <BranchPicker
              value={branchId}
              onChange={setBranchId}
              allowDefault={false}
            />
            <AgentPicker
              value={agentId}
              onChange={setAgentId}
              allowDefault={false}
            />
          </div>
        </CardContent>
      </Card>

      <h3 className="text-lg font-semibold">Edit Sales Items</h3>

      {/* Sales cards */}
      <div className="space-y-3">
        {uiSales.map((item, index) => {
          const profit = calcProfit(item.netPrice, item.sellPrice);
          return (
            <Card
              key={item.id}
              className="border-l-4 border-l-gray-500 shadow-sm"
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Receipt className="h-4 w-4" /> Sale #{index + 1}
                  </CardTitle>
                  <div className="flex gap-2 items-center">
                    <Label className="text-md font-medium text-indigo-700 flex items-center gap-1">
                      <Route className="h-3 w-3" /> Route Type :
                    </Label>
                    <Select
                      options={routeTypeOptions}
                      value={
                        item.routeType === "MIXED"
                          ? routeTypeOptions.find(
                              (o) =>
                                o.value ===
                                (isOriginKSA(item.destinations)
                                  ? "Internal"
                                  : "MIXED"),
                            ) || null
                          : routeTypeOptions.find(
                              (o) => o.value === item.routeType,
                            ) || null
                      }
                      placeholder="Based on Destinations"
                      menuPortalTarget={document.body}
                      styles={{
                        ...compactSelectStyles,
                        control: (b) => ({
                          ...compactSelectStyles.control(b),
                          backgroundColor: "#eef2ff",
                          borderColor: "#c7d2fe",
                        }),
                      }}
                      isDisabled
                    />
                    <div className="border" />
                    {item.isRefundedOriginal ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200"
                        title="A refunded sale can't be removed"
                        data-testid="refunded-tag"
                      >
                        <Undo2 className="h-3 w-3" /> Refunded
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeSale(item.id)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                {item.isRefundedOriginal && (
                  <div
                    className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                    data-testid="refunded-note"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      This sale was <strong>already refunded</strong> — only an admin can change it. After saving, open its refund and press{" "}
                      <strong>Sync now</strong> so the refund, its ledger entries and the negative sale follow these changes.
                    </span>
                  </div>
                )}
                {/* Row 1 */}
                <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Airline *
                    </Label>
                    <Select
                      options={airlineOptions}
                      value={
                        airlineOptions.find(
                          (o) => o.value === item.airlineId,
                        ) || null
                      }
                      onChange={(o) =>
                        updateSale(item.id, "airlineId", o?.value)
                      }
                      placeholder="Select airline"
                      menuPortalTarget={document.body}
                      styles={compactSelectStyles}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Document No *
                    </Label>
                    <Input
                      value={item.documentNo || ""}
                      onChange={(e) =>
                        updateSale(
                          item.id,
                          "documentNo",
                          e.target.value.toUpperCase(),
                        )
                      }
                      placeholder="e.g. 123"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      PNR
                    </Label>
                    <Input
                      value={item.pnr || ""}
                      onChange={(e) =>
                        updateSale(item.id, "pnr", e.target.value.toUpperCase())
                      }
                      placeholder="PNR Code"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Passenger Name
                    </Label>
                    <Input
                      value={item.paxName || ""}
                      onChange={(e) =>
                        updateSale(
                          item.id,
                          "paxName",
                          e.target.value.toUpperCase(),
                        )
                      }
                      placeholder="John Doe"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Vendor *
                    </Label>
                    <Select
                      options={vendorOptions}
                      value={
                        vendorOptions.find((o) => o.value === item.vendorId) ||
                        null
                      }
                      onChange={(o) =>
                        updateSale(item.id, "vendorId", o?.value)
                      }
                      placeholder="Select"
                      menuPortalTarget={document.body}
                      styles={compactSelectStyles}
                    />
                  </div>

                  {/* Destinations */}
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Destinations
                    </Label>
                    <DestinationsField
                      destinations={item.destinations}
                      onOpen={() =>
                        setDestinationDialog({ open: true, saleId: item.id })
                      }
                    />
                  </div>

                  {/* Payment — EditPaymentDialog */}
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Payment *
                    </Label>
                    <EditPaymentDialog
                      sale={item}
                      sellPrice={item.sellPrice}
                      customerOptions={customerOptions}
                      bankOptions={bankOptions}
                      posOptions={posOptions}
                      defaultBranchId={branchId || originalBranchId || null}
                      onConfirm={(result) =>
                        updateSale(item.id, "payment", result)
                      }
                    />
                  </div>
                </div>

                {/* Row 2: Financials */}
                <div
                  className={`grid grid-cols-2 ${
                    item.routeType === "DOMESTIC"
                      ? "md:grid-cols-9"
                      : "md:grid-cols-8"
                  } gap-3`}
                >
                  {/* Net (the net amount) + the vendor's service charges; the row's net price is their sum with the VAT on the charges */}
                  <VendorNetFields
                    item={item}
                    onChange={(f, v) => updateSale(item.id, f, v)}
                    size="sm"
                    netRequired
                    fareWithVat
                  >
                    {/* PAX VAT sits right after the basic fare (domestic routes only) */}
                    {item.routeType === "DOMESTIC" && (
                      <div className="space-y-1">
                        <Label className="text-xs font-medium text-orange-700">
                          D. Vat 15%
                          <SaudiRiyal size={15} />
                        </Label>
                        <div className="flex items-center gap-1 px-2 h-8 bg-orange-50 border border-orange-200 rounded text-xs font-semibold text-orange-700">
                          <Calculator className="h-3 w-3" />
                          {Number(item.paxVat || 0).toFixed(2)}
                        </div>
                      </div>
                    )}
                  </VendorNetFields>

                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Discount <SaudiRiyal size={15} />
                    </Label>
                    <Input
                      type="tel"
                      value={item.discount ?? ""}
                      onChange={(e) =>
                        updateSale(item.id, "discount", e.target.value)
                      }
                      aria-label="Discount"
                      placeholder="0.00"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Sell <SaudiRiyal size={15} />
                    </Label>
                    <AmountInput
                      value={item.sellPrice || ""}
                      onChange={(e) =>
                        updateSale(item.id, "sellPrice", e.target.value)
                      }
                      placeholder="0.00"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Paid <SaudiRiyal size={15} />
                    </Label>
                    <AmountInput
                      readOnly
                      value={item.paidAmount || ""}
                      onChange={(e) =>
                        updateSale(item.id, "paidAmount", e.target.value)
                      }
                      placeholder="0.00"
                      className="h-8 text-sm cursor-not-allowed"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-green-700">
                      Profit <SaudiRiyal size={15} />
                    </Label>
                    <div className="flex items-center gap-1 px-2 h-8 bg-green-50 border border-green-200 rounded text-xs font-semibold text-green-700">
                      <Calculator className="h-3 w-3" />
                      {profit}
                    </div>
                    {Number(item.vatAmount) > 0 && (
                      <p
                        className="text-[10px] leading-tight text-slate-500"
                        data-testid="profit-vat"
                      >
                        VAT 15%: {Number(item.vatAmount).toFixed(2)}
                      </p>
                    )}
                  </div>
                  {/* PAX VAT + vendor VAT + our VAT 15% */}
                  <TotalVatField item={item} />
                  <div className="space-y-1 md:col-span-2 lg:col-span-1">
                    <Label className="text-xs font-medium text-slate-600">
                      Remarks
                    </Label>
                    <Input
                      value={item.remarks || ""}
                      onChange={(e) =>
                        updateSale(item.id, "remarks", e.target.value)
                      }
                      placeholder="Note"
                      className="h-8 text-sm"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Summary */}
      <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-l-blue-500 shadow-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2 text-blue-800">
            <Calculator className="h-5 w-5" /> Financial Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div
            className={`grid grid-cols-2 ${uiSales.some((s) => s.routeType === "DOMESTIC") ? "md:grid-cols-7" : "md:grid-cols-6"} gap-4`}
          >
            {[
              {
                label: "Total Items",
                value: uiSales.length,
                color: "slate",
                noSAR: true,
              },
              {
                label: "Net Total",
                value: fmtTrunc(totals.net),
                color: "blue",
              },
              {
                label: "Total Discount",
                value: totals.discount.toFixed(2),
                color: "slate",
              },
              {
                label: "Sell Total",
                value: fmtTrunc(totals.sell),
                color: "purple",
              },
              ...(uiSales.some((s) => s.routeType === "DOMESTIC")
                ? [
                    {
                      label: "Total PAX VAT",
                      value: totals.paxVat.toFixed(2),
                      color: "orange",
                    },
                  ]
                : []),
              {
                label: "Total VAT (15%)",
                value: totals.vat.toFixed(2),
                color: "indigo",
              },
              {
                label: "Total Profit",
                value: fmtTrunc(totals.profit),
                color: "green",
              },
            ].map(({ label, value, color, noSAR }) => (
              <div
                key={label}
                className={`bg-white rounded-lg p-4 shadow-sm border border-${color}-200`}
              >
                <div className={`text-sm text-${color}-600 mb-1 font-medium`}>
                  {label}
                </div>
                <div
                  className={`flex items-center gap-1 text-3xl font-bold text-${color}-700`}
                >
                  {!noSAR && <SaudiRiyal size={18} />}
                  {value}
                </div>
              </div>
            ))}
          </div>

          {/* Payment method breakdown */}
          <div className="mt-4 pt-4 border-t border-blue-200/60">
            <div className="text-sm font-semibold text-blue-800 mb-2">
              Payment Breakdown
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {[
                {
                  label: "Total Cash",
                  value: paymentTotals.cash.toFixed(2),
                  color: "emerald",
                  Icon: Banknote,
                },
                {
                  label: "Total Bank Transfer",
                  value: paymentTotals.bank.toFixed(2),
                  color: "sky",
                  Icon: Building2,
                },
                {
                  label: "Total POS",
                  value: paymentTotals.pos.toFixed(2),
                  color: "cyan",
                  Icon: Terminal,
                },
                {
                  label: "Total Credit",
                  value: paymentTotals.credit.toFixed(2),
                  color: "violet",
                  Icon: CreditCard,
                },
              ].map(({ label, value, color, Icon }) => (
                <div
                  key={label}
                  className={`bg-white rounded-lg p-4 shadow-sm border border-${color}-200`}
                >
                  <div
                    className={`flex items-center gap-1.5 text-sm text-${color}-600 mb-1 font-medium`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </div>
                  <div
                    className={`flex items-center gap-1 text-3xl font-bold text-${color}-700`}
                  >
                    <SaudiRiyal size={18} />
                    {value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tabby / Tamara details — only when a credit sale (or split leg)
              was booked to a Tabby/Tamara customer */}
          {tabbyRows.length > 0 && (
            <div className="mt-4 rounded-lg border border-fuchsia-200 bg-fuchsia-50 p-4">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-fuchsia-700 mb-3">
                <Sparkles className="h-4 w-4" /> Tabby / Tamara Details
              </div>
              <div className="space-y-2">
                {tabbyRows.map((row, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-white rounded-md border border-fuchsia-100 p-2.5"
                  >
                    <div>
                      <div className="text-slate-400">Sale / Customer</div>
                      <div className="font-semibold text-slate-700 truncate">
                        {row.saleLabel} · {row.customerName}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Order Amount</div>
                      <div className="font-semibold text-slate-700">
                        {row.orderAmount.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Fee + VAT</div>
                      <div className="font-semibold text-rose-600">
                        -{row.totalDeduction.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">VAT (15%)</div>
                      <div className="font-semibold text-slate-700">
                        {row.vat.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Net Amount</div>
                      <div className="font-semibold text-fuchsia-700">
                        {row.netAmount.toFixed(2)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Save button */}
      <div className="flex justify-end pt-4">
        <Button
          onClick={handleSubmit}
          disabled={loading}
          className="bg-gradient-primary text-white h-11 px-8 text-base font-semibold gap-2"
        >
          {loading ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />{" "}
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" /> Save Changes
            </>
          )}
        </Button>
      </div>

      <ManageDestinationsDialog
        destinationDialog={destinationDialog}
        setDestinationDialog={setDestinationDialog}
        currentSaleForDialog={currentSaleForDialog}
        updateSale={updateSale}
        removeDestination={removeDestination}
        loadDestinationOptions={loadDestinationOptions}
      />
    </div>
  );
}
