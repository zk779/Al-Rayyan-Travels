"use client";

import { useState } from "react";
import { Input } from "../../shadcn/components/ui/input";
import { showAmount } from "./posFee";

// What is typed stays as typed; only a long value that has floating-point noise is cleaned (769.8389999999999 -> 769.839).
const clean = (v) => {
  const s = String(v ?? "");
  const m = s.match(/\.(\d+)$/);
  return m && m[1].length > 8 ? String(Math.round(Number(s) * 1e8) / 1e8) : s;
};

/**
 * An amount field whose stored value is EXACT (a POS sale's sell price is the exact net received, e.g. 769.838999)
 * but which is SHOWN with 2 fixed decimals, cut not rounded (769.83), until you click into it to edit.
 */
export default function AmountInput({ value, onChange, ...rest }) {
  const [focused, setFocused] = useState(false);
  return (
    <Input
      type="tel"
      {...rest}
      value={focused ? clean(value) : showAmount(value)}
      onChange={onChange}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}
