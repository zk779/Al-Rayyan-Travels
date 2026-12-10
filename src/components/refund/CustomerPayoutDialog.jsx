"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, HandCoins, Loader2 } from "lucide-react";
import { Button } from "../../../shadcn/components/ui/button";
import { Calendar } from "../../../shadcn/components/ui/calendar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../shadcn/components/ui/dialog";
import { Label } from "../../../shadcn/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "../../../shadcn/components/ui/popover";
import { appToast } from "../../../shadcn/components/ui/appToast";
import { PayoutPicker, Money } from "./RefundParts";

const API_BASE = import.meta.env.VITE_API_BASE_URL;

// the method a refund would get by default for this sale (same rule as a new refund / the API)
const defaultType = (refund) => {
  if (refund?.customerType === "TABBY_OR_TAMARA") return "CASH";
  const credit = ["CREDIT", "PARTIAL"].includes(String(refund?.salePaymentType || "").toUpperCase()) && !!refund?.customerId;
  if (credit) return "CUSTOMER_LEDGER";
  return String(refund?.salePaymentType || "").toUpperCase() === "BANK_TRANSFER" ? "BANK_TRANSFER" : "CASH";
};

/**
 * Pays the customer side of a Pay Later (DUE) refund: choose the payout method and the transfer date. The date is saved
 * with the refund and is the date of the customer payout ledger entry that this posts.
 */
export default function CustomerPayoutDialog({ refund, open, onOpenChange, onPaid }) {
  const [payoutDate, setPayoutDate] = useState(new Date());
  const [refundType, setRefundType] = useState("CASH");
  const [bankId, setBankId] = useState("");
  const [banks, setBanks] = useState([]);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  const hasCreditCustomer =
    !!refund?.customerId && ["CREDIT", "PARTIAL"].includes(String(refund?.salePaymentType || "").toUpperCase());
  const isTabbyTamara = refund?.customerType === "TABBY_OR_TAMARA";

  useEffect(() => {
    if (!open || !refund) return undefined;
    setPayoutDate(new Date());
    setRefundType(defaultType(refund));
    setBankId(refund.saleBankId || "");
    setTried(false);
    const controller = new AbortController();
    fetch(`${API_BASE}/api/banks?isActive=true`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((j) => setBanks(j.data || []))
      .catch(() => {});
    return () => controller.abort();
  }, [open, refund?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pay = async () => {
    setTried(true);
    if (refundType === "BANK_TRANSFER" && !bankId) {
      appToast.warning("Please select which bank account the customer is paid from.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/refunds/${refund.id}/payout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({
          payoutDate: payoutDate.toISOString(),
          refundType,
          bankId: refundType === "BANK_TRANSFER" ? bankId : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.error || "Failed to pay out the refund");
      appToast.success(`Customer payout done for invoice ${refund.invoiceNumber}`);
      onPaid?.(json.data, { refundType, bankName: banks.find((b) => b.id === bankId)?.bankName || null });
      onOpenChange(false);
    } catch (err) {
      appToast.error(err.message || "Failed to pay out the refund");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
              <HandCoins className="h-5 w-5" />
            </span>
            <div className="min-w-0 pr-6 text-left">
              <DialogTitle className="text-lg">Customer Payout</DialogTitle>
              <DialogDescription className="mt-0.5 text-[13px] leading-snug">
                Pay the customer for the refund of invoice <span className="font-mono font-semibold text-slate-700">{refund?.invoiceNumber}</span>.
                The payout ledger entry is posted with the transfer date you choose.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-rose-50/70 px-4 py-3 ring-1 ring-rose-100" data-testid="payout-amount">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-400">Due to the customer</p>
              <p className="text-xs text-slate-500">{refund?.customer && refund.customer !== "-" ? refund.customer : "Walk-in customer"}</p>
            </div>
            <Money value={refund?.netRefundToCustomer} className="text-xl font-bold text-rose-700" />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-600">
              Transfer date <span className="text-rose-500">*</span>
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-sm hover:border-slate-300"
                  data-testid="transfer-date"
                >
                  <CalendarIcon className="h-4 w-4 text-slate-400" />
                  {format(payoutDate, "PPP")}
                </button>
              </PopoverTrigger>
              <PopoverContent className="z-[100000] w-auto p-0">
                <Calendar
                  mode="single"
                  selected={payoutDate}
                  onSelect={(d) => {
                    if (!d) return;
                    // keep the picked day, stamped with the current time (a bare local midnight shifts the day in UTC)
                    const now = new Date();
                    const merged = new Date(d);
                    merged.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
                    setPayoutDate(merged);
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
            <p className="text-[11px] text-slate-400">Saved with the refund — it is the date of the customer payout ledger entry.</p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-600">Payout method</Label>
            <PayoutPicker
              refundType={refundType}
              onType={setRefundType}
              bankId={bankId}
              onBank={setBankId}
              banks={banks}
              hasCreditCustomer={hasCreditCustomer}
              isTabbyTamara={isTabbyTamara}
              customerName={refund?.customer}
              bankInvalid={tried}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={pay} disabled={saving} className="gap-2 bg-rose-600 text-white hover:bg-rose-700" data-testid="confirm-payout">
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Paying…
              </>
            ) : (
              "Confirm Payout"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
