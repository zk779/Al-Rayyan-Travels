"use client";

import { useState, useEffect, useMemo } from "react";
import {
  CreditCard,
  Banknote,
  Building2,
  Terminal,
  SplitSquareHorizontal,
  Check,
  SaudiRiyal,
} from "lucide-react";
import { Button } from "../../shadcn/components/ui/button";
import { Input } from "../../shadcn/components/ui/input";
import { Label } from "../../shadcn/components/ui/label";
import { Badge } from "../../shadcn/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../shadcn/components/ui/dialog";
import Select from "react-select";
import { calculatePosNetAmount, fmtTrunc, showAmount, posFeeFields } from "./posFee";

/* ─── Constants ─────────────────────────────────────────── */
// METHOD_META covers every real paymentType plus the "BANK_ACCOUNT"
// category (a UI-only grouping over BANK_TRANSFER / POS — never itself
// submitted as a paymentType).
const METHOD_META = {
  CASH: { value: "CASH", label: "Cash", icon: Banknote, color: "emerald" },
  BANK_ACCOUNT: {
    value: "BANK_ACCOUNT",
    label: "Bank Account",
    icon: Building2,
    color: "blue",
  },
  BANK_TRANSFER: {
    value: "BANK_TRANSFER",
    label: "Bank Transfer",
    icon: Building2,
    color: "blue",
  },
  POS: {
    value: "POS",
    label: "POS Machine",
    icon: Terminal,
    color: "cyan",
  },
  CREDIT: { value: "CREDIT", label: "Credit", icon: CreditCard, color: "violet" },
  PARTIAL: {
    value: "PARTIAL",
    label: "Partial / Split",
    icon: SplitSquareHorizontal,
    color: "amber",
  },
};

const METHODS = [
  METHOD_META.CASH,
  METHOD_META.BANK_ACCOUNT,
  METHOD_META.CREDIT,
  METHOD_META.PARTIAL,
];

const PARTIAL_COMBOS = [
  {
    value: "CASH+BANK_TRANSFER",
    label: "Cash + Bank Transfer",
    a: "CASH",
    b: "BANK_TRANSFER",
  },
  { value: "CASH+CREDIT", label: "Cash + Credit", a: "CASH", b: "CREDIT" },
  {
    value: "BANK_TRANSFER+CREDIT",
    label: "Bank Transfer + Credit",
    a: "BANK_TRANSFER",
    b: "CREDIT",
  },
  {
    value: "POS+BANK_TRANSFER",
    label: "POS + Bank Transfer",
    a: "POS",
    b: "BANK_TRANSFER",
  },
  { value: "POS+CASH", label: "POS + Cash", a: "POS", b: "CASH" },
];

const colorMap = {
  emerald: {
    bg: "bg-emerald-50",
    border: "border-emerald-400",
    text: "text-emerald-700",
    ring: "ring-emerald-400",
  },
  blue: {
    bg: "bg-blue-50",
    border: "border-blue-400",
    text: "text-blue-700",
    ring: "ring-blue-400",
  },
  violet: {
    bg: "bg-violet-50",
    border: "border-violet-400",
    text: "text-violet-700",
    ring: "ring-violet-400",
  },
  amber: {
    bg: "bg-amber-50",
    border: "border-amber-400",
    text: "text-amber-700",
    ring: "ring-amber-400",
  },
  cyan: {
    bg: "bg-cyan-50",
    border: "border-cyan-400",
    text: "text-cyan-700",
    ring: "ring-cyan-400",
  },
};

/* ─── Tabby / Tamara fee calculation ─────────────────────
   Fee            = 6.99% of Order Amount
   Deducted       = Fee + 1.5 SAR
   VAT            = 15% of Deducted
   Total Deduction = Deducted + VAT
   Net Amount     = Order Amount - Total Deduction
--------------------------------------------------------- */
const TABBY_FEE_RATE = 0.0699;
const TABBY_FIXED_FEE = 1.5;
const TABBY_VAT_RATE = 0.15;

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function calculateTabbyNetAmount(orderAmount) {
  const order = Number(orderAmount) || 0;
  const fee = order * TABBY_FEE_RATE;
  const deducted = fee + TABBY_FIXED_FEE;
  const vat = deducted * TABBY_VAT_RATE;
  const totalDeduction = deducted + vat;
  const amount = order - totalDeduction;
  return {
    fee: round2(fee),
    deducted: round2(deducted),
    vat: round2(vat),
    totalDeduction: round2(totalDeduction),
    amount: round2(amount),
  };
}

const getCustomerType = (id, customerOptions) =>
  customerOptions?.find((o) => o.value === id)?.customerType;

const compact = {
  control: (b) => ({
    ...b,
    minHeight: 32,
    height: 32,
    fontSize: "13px",
    boxShadow: "none",
  }),
  valueContainer: (b) => ({ ...b, height: 32, padding: "0 6px" }),
  input: (b) => ({ ...b, margin: 0, padding: 0 }),
  indicatorsContainer: (b) => ({ ...b, height: 32 }),
  menuPortal: (b) => ({ ...b, zIndex: 9999 }),
};

export function paymentDisplayLabel(paymentMeta) {
  if (!paymentMeta) return "Select";
  if (paymentMeta.type === "PARTIAL") {
    const combo = PARTIAL_COMBOS.find((c) => c.value === paymentMeta.combo);
    return combo ? `Split: ${combo.label}` : "Split Payment";
  }
  return METHOD_META[paymentMeta.type]?.label ?? paymentMeta.type;
}

const emptyPartial = (combo = "") => ({
  combo,
  aAmount: "",
  bAmount: "",
  aCustomerId: "",
  bCustomerId: "",
  aBankId: "",
  bBankId: "",
  aOrderAmount: "",
  bOrderAmount: "",
  aPosId: "",
  bPosId: "",
  aPosCardType: "",
  bPosCardType: "",
  aPosCommissionRate: null,
  bPosCommissionRate: null,
  aPosOrderAmount: "",
  bPosOrderAmount: "",
});

/* ─── Single payment slot (CASH / BANK_TRANSFER / CREDIT) ────── */
function SlotFields({
  methodValue,
  amount,
  setAmount,
  customerId,
  setCustomerId,
  bankId,
  setBankId,
  orderAmount,
  setOrderAmount,
  customerOptions,
  bankOptions,
}) {
  const slotColor =
    {
      CASH: "bg-emerald-50 border-emerald-200",
      BANK_TRANSFER: "bg-blue-50 border-blue-200",
      CREDIT: "bg-violet-50 border-violet-200",
    }[methodValue] ?? "bg-slate-50 border-slate-200";

  const selectedCustomerType =
    methodValue === "CREDIT"
      ? getCustomerType(customerId, customerOptions)
      : null;
  const isTabbyOrTamara = selectedCustomerType === "TABBY_OR_TAMARA";

  const tabbyCalc = useMemo(() => {
    if (!isTabbyOrTamara || !orderAmount) return null;
    return calculateTabbyNetAmount(orderAmount);
  }, [isTabbyOrTamara, orderAmount]);

  useEffect(() => {
    if (isTabbyOrTamara && tabbyCalc) {
      setAmount(String(tabbyCalc.amount));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTabbyOrTamara, tabbyCalc]);

  return (
    <div className={`space-y-2 p-3 rounded-lg border ${slotColor}`}>
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
        {METHOD_META[methodValue]?.label}
      </p>

      {methodValue === "CREDIT" && (
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">
            Customer *
          </Label>
          <Select
            options={customerOptions}
            value={customerOptions?.find((o) => o.value === customerId) || null}
            onChange={(o) => setCustomerId(o?.value || "")}
            placeholder="Select customer"
            menuPortalTarget={document.body}
            menuPosition="fixed"
            menuShouldBlockScroll={false}
            closeMenuOnScroll={false}
            styles={{
              ...compact,
              menuPortal: (base) => ({ ...base, zIndex: 999999 }),
              menu: (base) => ({
                ...base,
                zIndex: 999999,
                pointerEvents: "auto",
              }),
            }}
          />
        </div>
      )}

      {methodValue === "CREDIT" && isTabbyOrTamara && (
        <div className="space-y-2 p-3 rounded-lg border bg-fuchsia-50 border-fuchsia-200">
          <p className="text-xs font-semibold text-fuchsia-700 uppercase tracking-wide">
            Tabby / Tamara — Order Amount
          </p>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-slate-600">
              Order Amount <SaudiRiyal size={11} className="inline" />
            </Label>
            <Input
              type="tel"
              value={orderAmount}
              onChange={(e) => setOrderAmount(e.target.value)}
              placeholder="e.g. 1000"
              className="h-8 text-sm bg-white"
              autoFocus
            />
          </div>

          {tabbyCalc && (
            <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-fuchsia-200">
              <div className="flex justify-between">
                <span>Fee (6.99% + 1.5 SAR)</span>
                <span className="font-medium">
                  {tabbyCalc.deducted.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>VAT (15% of fee)</span>
                <span className="font-medium">{tabbyCalc.vat.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Total deduction</span>
                <span className="font-medium">
                  {tabbyCalc.totalDeduction.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-fuchsia-700 pt-1 border-t border-fuchsia-200 mt-1">
                <span>Net Amount</span>
                <span>{tabbyCalc.amount.toFixed(2)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="space-y-1">
        <Label className="text-xs font-medium text-slate-600">
          Amount <SaudiRiyal size={11} className="inline" />
          {isTabbyOrTamara && (
            <span className="ml-1 font-normal normal-case text-slate-400">
              (auto-calculated)
            </span>
          )}
        </Label>
        <Input
          type="tel"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          className={`h-8 text-sm ${isTabbyOrTamara ? "bg-slate-100 cursor-not-allowed text-slate-500" : ""}`}
          readOnly={isTabbyOrTamara}
          disabled={isTabbyOrTamara}
        />
      </div>

      {methodValue === "BANK_TRANSFER" && (
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">
            Bank Account *
          </Label>
          <Select
            options={bankOptions}
            value={bankOptions?.find((o) => o.value === bankId) || null}
            onChange={(o) => setBankId(o?.value || "")}
            placeholder="Select bank"
            menuPortalTarget={document.body}
            menuPosition="fixed"
            menuShouldBlockScroll={false}
            closeMenuOnScroll={false}
            styles={{
              ...compact,
              menuPortal: (base) => ({ ...base, zIndex: 999999 }),
              menu: (base) => ({
                ...base,
                zIndex: 999999,
                pointerEvents: "auto",
              }),
            }}
          />
        </div>
      )}
    </div>
  );
}

/* ─── POS payment slot: machine → card type → order amount ──── */
function PosFields({
  posId,
  setPosId,
  posCardType,
  setPosCardType,
  posCommissionRate,
  setPosCommissionRate,
  posOrderAmount,
  setPosOrderAmount,
  amount,
  setAmount,
  posOptions,
}) {
  const selectedPos = posOptions?.find((o) => o.value === posId) || null;
  const cardTypeOptions = (selectedPos?.commissionTypes || []).map((c) => ({
    value: c.cardType,
    label:
      c.commissionRate != null
        ? `${c.cardType} (${c.commissionRate}%)`
        : c.cardType,
    commissionRate: c.commissionRate,
  }));

  const posCalc = useMemo(() => {
    if (!posOrderAmount || posCommissionRate == null) return null;
    return calculatePosNetAmount(posOrderAmount, posCommissionRate);
  }, [posOrderAmount, posCommissionRate]);

  useEffect(() => {
    if (posCalc) setAmount(String(posCalc.amount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posCalc]);

  return (
    <div className="space-y-2 p-3 rounded-lg border bg-cyan-50 border-cyan-200">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
        POS Machine
      </p>

      <div className="space-y-1">
        <Label className="text-xs font-medium text-slate-600">
          POS Machine *
        </Label>
        <Select
          options={posOptions}
          value={selectedPos}
          onChange={(o) => {
            setPosId(o?.value || "");
            setPosCardType("");
            setPosCommissionRate(null);
            setPosOrderAmount("");
            setAmount("");
          }}
          placeholder="Select POS machine"
          menuPortalTarget={document.body}
          menuPosition="fixed"
          menuShouldBlockScroll={false}
          closeMenuOnScroll={false}
          styles={{
            ...compact,
            menuPortal: (base) => ({ ...base, zIndex: 999999 }),
            menu: (base) => ({ ...base, zIndex: 999999, pointerEvents: "auto" }),
          }}
        />
      </div>

      {selectedPos && (
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">
            Card Type *
          </Label>
          <Select
            options={cardTypeOptions}
            value={cardTypeOptions.find((o) => o.value === posCardType) || null}
            onChange={(o) => {
              setPosCardType(o?.value || "");
              setPosCommissionRate(o?.commissionRate ?? null);
              setPosOrderAmount("");
              setAmount("");
            }}
            placeholder="Select card type"
            menuPortalTarget={document.body}
            menuPosition="fixed"
            menuShouldBlockScroll={false}
            closeMenuOnScroll={false}
            styles={{
              ...compact,
              menuPortal: (base) => ({ ...base, zIndex: 999999 }),
              menu: (base) => ({ ...base, zIndex: 999999, pointerEvents: "auto" }),
            }}
          />
        </div>
      )}

      {posCardType && (
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">
            Order Amount <SaudiRiyal size={11} className="inline" />
          </Label>
          <Input
            type="tel"
            value={posOrderAmount}
            onChange={(e) => setPosOrderAmount(e.target.value)}
            placeholder="e.g. 1000"
            className="h-8 text-sm bg-white"
            autoFocus
          />
        </div>
      )}

      {posCalc && (
        <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-cyan-200">
          <div className="flex justify-between">
            <span>Commission ({posCommissionRate}%)</span>
            <span className="font-medium">-{fmtTrunc(posCalc.fee)}</span>
          </div>
          <div className="flex justify-between">
            <span>VAT on commission (15%)</span>
            <span className="font-medium">-{fmtTrunc(posCalc.vat)}</span>
          </div>
          <div className="flex justify-between text-sm font-semibold text-cyan-700 pt-1 border-t border-cyan-200 mt-1">
            <span>Sell Amount (after commission + VAT)</span>
            <span>{fmtTrunc(posCalc.amount)}</span>
          </div>
        </div>
      )}

      <div className="space-y-1">
        <Label className="text-xs font-medium text-slate-600">
          Amount <SaudiRiyal size={11} className="inline" />
          <span className="ml-1 font-normal normal-case text-slate-400">
            (auto-calculated)
          </span>
        </Label>
        <Input
          type="tel"
          value={showAmount(amount)}
          readOnly
          disabled
          placeholder="0.00"
          className="h-8 text-sm bg-slate-100 cursor-not-allowed text-slate-500"
        />
      </div>
    </div>
  );
}

/* ─── Main Component ─────────────────────────────────────── */
export default function PaymentDialog({
  sale,
  sellPrice,
  customerOptions = [],
  bankOptions = [],
  posOptions = [],
  onConfirm,
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("");
  const [amount, setAmount] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [bankId, setBankId] = useState("");
  const [orderAmount, setOrderAmount] = useState("");
  const [posId, setPosId] = useState("");
  const [posCardType, setPosCardType] = useState("");
  const [posCommissionRate, setPosCommissionRate] = useState(null);
  const [posOrderAmount, setPosOrderAmount] = useState("");
  const [partial, setPartial] = useState(emptyPartial());

  const sell = Number(sellPrice) || 0;

  const resetFields = () => {
    setAmount("");
    setCustomerId("");
    setBankId("");
    setOrderAmount("");
    setPosId("");
    setPosCardType("");
    setPosCommissionRate(null);
    setPosOrderAmount("");
    setPartial(emptyPartial());
  };

  useEffect(() => {
    if (!open) return;
    const meta = sale.paymentMeta;
    if (!meta) {
      setMode("");
      resetFields();
      return;
    }
    setMode(meta.type);
    if (meta.type !== "PARTIAL") {
      setAmount(sale.paidAmount || "");
      setCustomerId(sale.customerId || "");
      setBankId(meta.bankId || "");
      setOrderAmount(meta.orderAmount || "");
      setPosId(meta.posId || "");
      setPosCardType(meta.posCardType || "");
      setPosCommissionRate(meta.posCommissionRate ?? null);
      setPosOrderAmount(meta.posOrderAmount || "");
      setPartial(emptyPartial());
    } else {
      setOrderAmount("");
      setPartial({
        combo: meta.combo ?? "",
        aAmount: meta.aAmount ?? "",
        bAmount: meta.bAmount ?? "",
        aCustomerId: meta.aCustomerId ?? "",
        bCustomerId: meta.bCustomerId ?? "",
        aBankId: meta.aBankId ?? "",
        bBankId: meta.bBankId ?? "",
        aOrderAmount: meta.aOrderAmount ?? "",
        bOrderAmount: meta.bOrderAmount ?? "",
        aPosId: meta.aPosId ?? "",
        bPosId: meta.bPosId ?? "",
        aPosCardType: meta.aPosCardType ?? "",
        bPosCardType: meta.bPosCardType ?? "",
        aPosCommissionRate: meta.aPosCommissionRate ?? null,
        bPosCommissionRate: meta.bPosCommissionRate ?? null,
        aPosOrderAmount: meta.aPosOrderAmount ?? "",
        bPosOrderAmount: meta.bPosOrderAmount ?? "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const selectedCombo = PARTIAL_COMBOS.find((c) => c.value === partial.combo);
  const partialTotal =
    (Number(partial.aAmount) || 0) + (Number(partial.bAmount) || 0);
  const partialRemaining = sell - partialTotal;

  // Actual cash-in-hand — excludes the CREDIT leg, since that portion is a
  // receivable (due), not money received.
  const partialPaidAmount =
    (selectedCombo?.a !== "CREDIT" ? Number(partial.aAmount) || 0 : 0) +
    (selectedCombo?.b !== "CREDIT" ? Number(partial.bAmount) || 0 : 0);

  const isTabbyOrTamara =
    mode === "CREDIT" &&
    getCustomerType(customerId, customerOptions) === "TABBY_OR_TAMARA";

  const aIsTabbyOrTamara =
    selectedCombo?.a === "CREDIT" &&
    getCustomerType(partial.aCustomerId, customerOptions) === "TABBY_OR_TAMARA";
  const bIsTabbyOrTamara =
    selectedCombo?.b === "CREDIT" &&
    getCustomerType(partial.bCustomerId, customerOptions) === "TABBY_OR_TAMARA";

  const partialHasPos = selectedCombo?.a === "POS" || selectedCombo?.b === "POS";

  // One half of a split payment: a POS leg gets the full machine → card
  // type → order amount flow, every other method the regular slot fields.
  const renderPartialSlot = (side) => {
    const method = selectedCombo[side];
    const set = (field) => (v) =>
      setPartial((p) => ({ ...p, [`${side}${field}`]: v }));

    if (method === "POS") {
      return (
        <PosFields
          posId={partial[`${side}PosId`]}
          setPosId={set("PosId")}
          posCardType={partial[`${side}PosCardType`]}
          setPosCardType={set("PosCardType")}
          posCommissionRate={partial[`${side}PosCommissionRate`]}
          setPosCommissionRate={set("PosCommissionRate")}
          posOrderAmount={partial[`${side}PosOrderAmount`]}
          setPosOrderAmount={set("PosOrderAmount")}
          amount={partial[`${side}Amount`]}
          setAmount={set("Amount")}
          posOptions={posOptions}
        />
      );
    }

    return (
      <SlotFields
        methodValue={method}
        amount={partial[`${side}Amount`]}
        setAmount={set("Amount")}
        customerId={partial[`${side}CustomerId`]}
        setCustomerId={(v) =>
          setPartial((p) => ({
            ...p,
            [`${side}CustomerId`]: v,
            [`${side}OrderAmount`]: "",
          }))
        }
        bankId={partial[`${side}BankId`]}
        setBankId={set("BankId")}
        orderAmount={partial[`${side}OrderAmount`]}
        setOrderAmount={set("OrderAmount")}
        customerOptions={customerOptions}
        bankOptions={bankOptions}
      />
    );
  };

  const isValid = () => {
    if (!mode) return false;
    if (mode === "BANK_ACCOUNT") return false; // category screen only
    if (mode === "CREDIT" && !customerId) return false;
    if (mode === "CREDIT" && isTabbyOrTamara) {
      if (!orderAmount || Number(orderAmount) <= 0) return false;
    }
    if (mode === "BANK_TRANSFER" && !bankId) return false;
    if (mode === "POS") {
      if (!posId || !posCardType) return false;
      if (!posOrderAmount || Number(posOrderAmount) <= 0) return false;
    }
    if (mode === "PARTIAL") {
      if (!partial.combo || !partial.aAmount || !partial.bAmount) return false;
      if (selectedCombo?.a === "CREDIT" && !partial.aCustomerId) return false;
      if (selectedCombo?.b === "CREDIT" && !partial.bCustomerId) return false;
      if (selectedCombo?.a === "BANK_TRANSFER" && !partial.aBankId)
        return false;
      if (selectedCombo?.b === "BANK_TRANSFER" && !partial.bBankId)
        return false;
      for (const side of ["a", "b"]) {
        if (selectedCombo?.[side] !== "POS") continue;
        if (!partial[`${side}PosId`] || !partial[`${side}PosCardType`])
          return false;
        if (
          !partial[`${side}PosOrderAmount`] ||
          Number(partial[`${side}PosOrderAmount`]) <= 0
        )
          return false;
      }
      if (
        aIsTabbyOrTamara &&
        (!partial.aOrderAmount || Number(partial.aOrderAmount) <= 0)
      )
        return false;
      if (
        bIsTabbyOrTamara &&
        (!partial.bOrderAmount || Number(partial.bOrderAmount) <= 0)
      )
        return false;
    }
    return true;
  };

  const handleConfirm = () => {
    let result;

    if (mode !== "PARTIAL") {
      result = {
        paymentType: mode,
        paymentMeta: {
          type: mode,
          bankId: bankId || null,
          posId: mode === "POS" ? posId || null : null,
          posCardType: mode === "POS" ? posCardType || null : null,
          posCommissionRate: mode === "POS" ? (posCommissionRate ?? null) : null,
          ...(mode === "POS" && posOrderAmount
            ? {
                posOrderAmount,
                posFeeBreakdown: calculatePosNetAmount(
                  posOrderAmount,
                  posCommissionRate,
                ),
              }
            : {}),
          ...(isTabbyOrTamara
            ? {
                orderAmount,
                feeBreakdown: calculateTabbyNetAmount(orderAmount),
              }
            : {}),
        },
        bankId: mode === "BANK_TRANSFER" ? bankId : null,
        posId: mode === "POS" ? posId : null,
        posCardType: mode === "POS" ? posCardType : null,
        posCommissionRate: mode === "POS" ? posCommissionRate : null,
        // what the customer paid on the card, the machine's commission and the VAT on it (stored with the sale)
        ...(mode === "POS" ? posFeeFields(posOrderAmount, posCommissionRate) : {}),
        customerId: mode === "CREDIT" ? customerId : "",
        paidAmount: amount || String(sell),
        paymentLegs: null,
      };
    } else {
      result = {
        paymentType: "PARTIAL",
        paymentMeta: {
          type: "PARTIAL",
          combo: partial.combo,
          aMethod: selectedCombo.a,
          bMethod: selectedCombo.b,
          aAmount: partial.aAmount,
          bAmount: partial.bAmount,
          aCustomerId: partial.aCustomerId || null,
          bCustomerId: partial.bCustomerId || null,
          aBankId: partial.aBankId || null,
          bBankId: partial.bBankId || null,
          // POS leg details — posOrderAmount is deliberately NOT named
          // aOrderAmount/bOrderAmount, which the sale row treats as the
          // Tabby/Tamara signal (and zeroes out Paid for).
          aPosId: selectedCombo.a === "POS" ? partial.aPosId || null : null,
          bPosId: selectedCombo.b === "POS" ? partial.bPosId || null : null,
          aPosCardType:
            selectedCombo.a === "POS" ? partial.aPosCardType || null : null,
          bPosCardType:
            selectedCombo.b === "POS" ? partial.bPosCardType || null : null,
          aPosCommissionRate:
            selectedCombo.a === "POS" ? (partial.aPosCommissionRate ?? null) : null,
          bPosCommissionRate:
            selectedCombo.b === "POS" ? (partial.bPosCommissionRate ?? null) : null,
          ...(selectedCombo.a === "POS" && partial.aPosOrderAmount
            ? {
                aPosOrderAmount: partial.aPosOrderAmount,
                aPosFee: posFeeFields(partial.aPosOrderAmount, partial.aPosCommissionRate).posFee,
                aPosFeeVat: posFeeFields(partial.aPosOrderAmount, partial.aPosCommissionRate).posFeeVat,
              }
            : {}),
          ...(selectedCombo.b === "POS" && partial.bPosOrderAmount
            ? {
                bPosOrderAmount: partial.bPosOrderAmount,
                bPosFee: posFeeFields(partial.bPosOrderAmount, partial.bPosCommissionRate).posFee,
                bPosFeeVat: posFeeFields(partial.bPosOrderAmount, partial.bPosCommissionRate).posFeeVat,
              }
            : {}),
          ...(aIsTabbyOrTamara
            ? {
                aOrderAmount: partial.aOrderAmount,
                aFeeBreakdown: calculateTabbyNetAmount(partial.aOrderAmount),
              }
            : {}),
          ...(bIsTabbyOrTamara
            ? {
                bOrderAmount: partial.bOrderAmount,
                bFeeBreakdown: calculateTabbyNetAmount(partial.bOrderAmount),
              }
            : {}),
        },
        paymentLegs: [
          {
            method: selectedCombo.a,
            amount: Number(partial.aAmount),
            bankId:
              selectedCombo.a === "BANK_TRANSFER" ? partial.aBankId : null,
            customerId:
              selectedCombo.a === "CREDIT" ? partial.aCustomerId : null,
            posId: selectedCombo.a === "POS" ? partial.aPosId : null,
            posCardType:
              selectedCombo.a === "POS" ? partial.aPosCardType : null,
            posCommissionRate:
              selectedCombo.a === "POS" ? partial.aPosCommissionRate : null,
            ...(selectedCombo.a === "POS"
              ? posFeeFields(partial.aPosOrderAmount, partial.aPosCommissionRate)
              : {}),
          },
          {
            method: selectedCombo.b,
            amount: Number(partial.bAmount),
            bankId:
              selectedCombo.b === "BANK_TRANSFER" ? partial.bBankId : null,
            customerId:
              selectedCombo.b === "CREDIT" ? partial.bCustomerId : null,
            posId: selectedCombo.b === "POS" ? partial.bPosId : null,
            posCardType:
              selectedCombo.b === "POS" ? partial.bPosCardType : null,
            posCommissionRate:
              selectedCombo.b === "POS" ? partial.bPosCommissionRate : null,
            ...(selectedCombo.b === "POS"
              ? posFeeFields(partial.bPosOrderAmount, partial.bPosCommissionRate)
              : {}),
          },
        ],
        bankId: partial.aBankId || partial.bBankId || null,
        posId: null,
        posCardType: null,
        posCommissionRate: null,
        customerId: partial.aCustomerId || partial.bCustomerId || "",
        // Only the CASH/BANK_TRANSFER leg counts as "paid" — the CREDIT leg
        // is a receivable, not cash received.
        paidAmount: String(partialPaidAmount),
        // sellPrice = both legs combined (what the customer actually owes in total)
        sellPrice: String(partialTotal),
      };
    }

    onConfirm(result);
    setOpen(false);
  };

  const selectedMethod = METHOD_META[mode];
  const triggerColors = selectedMethod ? colorMap[selectedMethod.color] : null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`h-8 w-full text-xs font-medium rounded border px-2 flex items-center gap-1.5 transition-all
          ${
            triggerColors
              ? `${triggerColors.bg} ${triggerColors.border} ${triggerColors.text}`
              : "bg-white border-gray-300 text-gray-400 hover:border-gray-400"
          }`}
      >
        {selectedMethod ? (
          <>
            <selectedMethod.icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {paymentDisplayLabel(sale.paymentMeta)}
            </span>
          </>
        ) : (
          <span>Select Payment</span>
        )}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        {/* max height + scroll: a split payment with a POS leg is taller than many screens; without this the
            Confirm button ends up off-screen and unreachable. The Confirm button stays pinned at the bottom. */}
        <DialogContent
          className={`max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain ${
            mode === "PARTIAL" && partialHasPos ? "max-w-2xl" : "max-w-md"
          }`}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <CreditCard className="h-4 w-4" /> Payment Method
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2">
            {METHODS.map((m) => {
              const c = colorMap[m.color];
              const active =
                m.value === "BANK_ACCOUNT"
                  ? mode === "BANK_ACCOUNT" ||
                    mode === "BANK_TRANSFER" ||
                    mode === "POS"
                  : mode === m.value;
              return (
                <button
                  key={m.value}
                  onClick={() => {
                    setMode(m.value);
                    resetFields();
                  }}
                  className={`flex items-center gap-2 p-3 rounded-lg border-2 text-sm font-medium transition-all
                    ${active ? `${c.bg} ${c.border} ${c.text} ring-2 ${c.ring} ring-offset-1` : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"}`}
                >
                  <m.icon className="h-4 w-4" />
                  {m.label}
                  {active && <Check className="h-3.5 w-3.5 ml-auto" />}
                </button>
              );
            })}
          </div>

          {mode === "CASH" && (
            <SlotFields
              methodValue="CASH"
              amount={amount}
              setAmount={setAmount}
            />
          )}

          {mode === "BANK_ACCOUNT" && (
            <div className="space-y-1">
              <Label className="text-xs font-medium text-slate-600">
                Choose Bank Payment Type
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setMode("BANK_TRANSFER");
                    resetFields();
                  }}
                  className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-lg border-2 border-gray-200 bg-white text-sm font-medium text-gray-600 hover:border-blue-300 hover:bg-blue-50 transition-all aspect-square"
                >
                  <Building2 className="h-6 w-6" />
                  Bank Transfer
                </button>
                <button
                  onClick={() => {
                    setMode("POS");
                    resetFields();
                  }}
                  className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-lg border-2 border-gray-200 bg-white text-sm font-medium text-gray-600 hover:border-cyan-300 hover:bg-cyan-50 transition-all aspect-square"
                >
                  <Terminal className="h-6 w-6" />
                  POS Machine
                </button>
              </div>
            </div>
          )}

          {mode === "BANK_TRANSFER" && (
            <>
              <button
                onClick={() => {
                  setMode("BANK_ACCOUNT");
                  resetFields();
                }}
                className="text-xs text-blue-600 hover:underline"
              >
                ← Change bank payment type
              </button>
              <SlotFields
                methodValue="BANK_TRANSFER"
                amount={amount}
                setAmount={setAmount}
                bankId={bankId}
                setBankId={setBankId}
                bankOptions={bankOptions}
              />
            </>
          )}

          {mode === "POS" && (
            <>
              <button
                onClick={() => {
                  setMode("BANK_ACCOUNT");
                  resetFields();
                }}
                className="text-xs text-cyan-600 hover:underline"
              >
                ← Change bank payment type
              </button>
              <PosFields
                posId={posId}
                setPosId={setPosId}
                posCardType={posCardType}
                setPosCardType={setPosCardType}
                posCommissionRate={posCommissionRate}
                setPosCommissionRate={setPosCommissionRate}
                posOrderAmount={posOrderAmount}
                setPosOrderAmount={setPosOrderAmount}
                amount={amount}
                setAmount={setAmount}
                posOptions={posOptions}
              />
            </>
          )}

          {mode === "CREDIT" && (
            <SlotFields
              methodValue="CREDIT"
              amount={amount}
              setAmount={setAmount}
              customerId={customerId}
              setCustomerId={(id) => {
                setCustomerId(id);
                setOrderAmount("");
              }}
              customerOptions={customerOptions}
              orderAmount={orderAmount}
              setOrderAmount={setOrderAmount}
            />
          )}

          {mode === "PARTIAL" && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">
                  Choose Split Type
                </Label>
                <div className="grid grid-cols-1 gap-1.5">
                  {PARTIAL_COMBOS.map((c) => (
                    <button
                      key={c.value}
                      onClick={() => setPartial(emptyPartial(c.value))}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-all text-left
                        ${partial.combo === c.value ? "bg-amber-50 border-amber-400 text-amber-700 ring-1 ring-amber-400" : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"}`}
                    >
                      {partial.combo === c.value ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      ) : (
                        <div className="h-3.5 w-3.5 rounded-full border border-gray-300 shrink-0" />
                      )}
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedCombo && (
                <div className="grid grid-cols-2 gap-3">
                  {renderPartialSlot("a")}
                  {renderPartialSlot("b")}
                </div>
              )}

              {selectedCombo && (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-100 border border-slate-200">
                  <span className="text-xs text-slate-500 font-medium">
                    Total entered
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600 font-semibold">
                      <SaudiRiyal size={10} className="inline mr-0.5" />
                      {fmtTrunc(partialTotal)}
                    </span>
                    <Badge
                      className={`text-xs ${Math.abs(partialRemaining) < 0.01 ? "bg-green-100 text-green-700 border-green-200" : "bg-orange-100 text-orange-700 border-orange-200"}`}
                    >
                      {Math.abs(partialRemaining) < 0.01
                        ? "✓ Balanced"
                        : `Remaining: ${fmtTrunc(partialRemaining)}`}
                    </Badge>
                  </div>
                </div>
              )}
            </div>
          )}

          {mode && (
            <div className="sticky bottom-0 z-10 -mx-6 -mb-6 border-t bg-background/95 px-6 pb-6 pt-3 backdrop-blur">
              <Button
                onClick={handleConfirm}
                disabled={!isValid()}
                className="w-full bg-gradient-primary text-white"
              >
                Confirm Payment
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
