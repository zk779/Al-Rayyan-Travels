"use client";

import { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import { Building2 } from "lucide-react";
import { Label } from "../../shadcn/components/ui/label";
import { useCanPickPaymentBranch } from "../utils/useCanPickPaymentBranch";

const API_BASE = import.meta.env.VITE_API_BASE_URL;

const styles = {
  control: (b, s) => ({
    ...b,
    minHeight: 40,
    borderRadius: 8,
    boxShadow: s.isFocused ? "0 0 0 3px rgba(100,116,139,0.18)" : "none",
    borderColor: s.isFocused ? "#64748b" : b.borderColor,
    fontSize: "14px",
  }),
  menuPortal: (b) => ({ ...b, zIndex: 9999 }),
};

/**
 * Which branch a payment is received for — only for a role with the PAYMENT_ALL_BRANCHES permission (the Sub Agent)
 * and admins; renders nothing for anyone else (their payments stay on their own branch).
 *   value "" = my own branch (new payments only; an existing payment always has one to show).
 */
export default function PaymentBranchPicker({ value, onChange, allowDefault = true, label = "Branch", className = "" }) {
  const canPick = useCanPickPaymentBranch();
  const [branches, setBranches] = useState([]);
  const token = localStorage.getItem("token");

  useEffect(() => {
    if (!canPick) return undefined;
    const controller = new AbortController();
    fetch(`${API_BASE}/api/branches`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then((r) => r.json())
      .then((j) => setBranches((j.data || []).filter((b) => b.isActive !== false)))
      .catch(() => {});
    return () => controller.abort();
  }, [canPick, token]);

  const options = useMemo(() => branches.map((b) => ({ value: b.id, label: `${b.name} (${b.code})` })), [branches]);
  if (!canPick) return null;

  return (
    <div className={`space-y-1.5 ${className}`} data-testid="payment-branch-picker">
      <Label className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
        <Building2 className="h-3.5 w-3.5 text-indigo-500" /> {label}
        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">All branches</span>
      </Label>
      <Select
        options={options}
        value={options.find((o) => o.value === value) || null}
        onChange={(o) => onChange(o?.value || "")}
        isClearable={allowDefault}
        placeholder={allowDefault ? "My branch (default)" : "Select branch"}
        menuPortalTarget={document.body}
        styles={styles}
        aria-label={label}
      />
    </div>
  );
}
