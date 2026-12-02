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

/** An amount exactly as it is: at least 2 decimals, more only when it really has them (0.4095, 386.8605). */
export function fmtExact(n) {
  const v = exact(n);
  if (!isFinite(v)) return "0.00";
  const s = String(v);
  const [i, d = ""] = s.split(".");
  return d.length >= 2 ? s : `${i}.${d.padEnd(2, "0")}`;
}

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
