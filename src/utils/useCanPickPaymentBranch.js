import { useAuth } from "../context/AuthContext";
import { useIsAdmin } from "./useIsAdmin";

/** True when this user may record / move a payment for any branch (the PAYMENT_ALL_BRANCHES permission, or admin). */
export function useCanPickPaymentBranch() {
  const auth = useAuth();
  const isAdmin = useIsAdmin();
  return isAdmin || !!auth?.hasPermission?.("PAYMENT_ALL_BRANCHES");
}
