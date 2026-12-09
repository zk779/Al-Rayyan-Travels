// What a POS machine takes off a card payment:
//   commission (fee) = commission rate % of the order amount (what the customer paid on the card)
//   VAT              = 15% of that commission
//   net amount       = order - commission - VAT      (what reaches the bank)
// Payments saved before the VAT was deducted only had the commission taken off (withVat = false).
export const POS_FEE_VAT_RATE = 0.15;

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
// Payment amounts are NOT rounded to halalas (390 @0.7% -> commission 2.73, VAT 0.4095, net 386.8605): this only removes
// binary floating-point noise (2.7299999999999995 -> 2.73).
const exact = (n) => Math.round(Number(n) * 1e8) / 1e8;

/**
 * How an amount is SHOWN: 2 fixed decimals, cut — never rounded up (769.838999 -> 769.83, 2036.8605 -> 2036.86).
 * What is stored and calculated stays exact; only the display is cut.
 */
export function fmtTrunc(n, grouped = false) {
  const v = Number(n);
  if (!isFinite(v)) return "0.00";
  const clean = Math.round(v * 1e8) / 1e8; // floating-point noise (769.8389999999999) is not a real digit
  const [i, d = ""] = Math.abs(clean).toFixed(8).split(".");
  const cents = d.slice(0, 2);
  const sign = clean < 0 && (Number(i) > 0 || /[1-9]/.test(cents)) ? "-" : "";
  return `${sign}${grouped ? Number(i).toLocaleString("en-US") : i}.${cents}`;
}

/** An input's text while it is NOT being typed in: the exact value, shown with 2 cut decimals ("" stays ""). */
export const showAmount = (v) => (v === "" || v == null || isNaN(Number(v)) ? (v ?? "") : fmtTrunc(v));

export function calculatePosNetAmount(orderAmount, commissionRate, withVat = true) {
  const order = Number(orderAmount) || 0;
  const rate = Number(commissionRate) || 0;
  const fee = exact(order * (rate / 100));
  const vat = withVat ? exact(fee * POS_FEE_VAT_RATE) : 0;
  return { fee, vat, totalDeduction: exact(fee + vat), amount: exact(order - fee - vat) };
}

/** Order amount from a saved net amount + rate (for a payment saved without its order amount). */
export function reversePosOrderAmount(netAmount, commissionRate, withVat = false) {
  const net = Number(netAmount) || 0;
  const rate = (Number(commissionRate) || 0) / 100;
  const k = withVat ? rate * (1 + POS_FEE_VAT_RATE) : rate;
  if (k >= 1) return net;
  return r2(net / (1 - k));
}

/** The three figures a payment stores: { posOrderAmount, posFee, posFeeVat } (all null when there is no order amount). */
export function posFeeFields(orderAmount, commissionRate) {
  if (!(Number(orderAmount) > 0)) return { posOrderAmount: null, posFee: null, posFeeVat: null };
  const c = calculatePosNetAmount(orderAmount, commissionRate, true);
  return { posOrderAmount: exact(orderAmount), posFee: c.fee, posFeeVat: c.vat };
}
