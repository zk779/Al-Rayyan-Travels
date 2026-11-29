import { useAuth } from "../context/AuthContext";
import { useIsAdmin } from "./useIsAdmin";

/** The signed-in user's branch id (null when unknown) and whether they are an ADMIN. */
export function usePosBranchScope() {
  const auth = useAuth();
  const isAdmin = useIsAdmin();
  let branchId = auth?.user?.branchId ?? null;
  if (!branchId) {
    try {
      branchId = JSON.parse(localStorage.getItem("user"))?.branchId ?? null;
    } catch {
      branchId = null;
    }
  }
  return { isAdmin, branchId };
}

/**
 * POS machines the user may pick in a sale: an ADMIN sees all of them, everyone else only the terminals set
 * up for their own branch. `keepIds` are terminals already used by the sale being edited, so an existing sale
 * still shows the POS it was paid with.
 */
export function scopePosOptions(posOptions = [], { isAdmin, branchId }, keepIds = []) {
  if (isAdmin) return posOptions;
  const keep = new Set((keepIds || []).filter(Boolean).map(String));
  return posOptions.filter(
    (o) => (branchId && String(o.branchId || "") === String(branchId)) || keep.has(String(o.value)),
  );
}

/** Every POS id the given sale rows were paid with (single payment, split legs, saved payment meta). */
export function posIdsInUse(rows = []) {
  const ids = [];
  for (const r of rows || []) {
    ids.push(r?.posId, r?.pos?.id, r?.paymentMeta?.aPosId, r?.paymentMeta?.bPosId);
    for (const leg of r?.payments || []) ids.push(leg?.pos?.id, leg?.posId);
    for (const leg of r?.paymentLegs || []) ids.push(leg?.posId);
  }
  return ids.filter(Boolean);
}
