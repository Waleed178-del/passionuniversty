/** Shared client helpers for the fees and billing screens. */
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const PAYMENT_METHODS = ["cash", "bank_transfer", "cheque", "card", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type InvoiceStatus =
  | "draft"
  | "issued"
  | "sent"
  | "partial"
  | "paid"
  | "overdue"
  | "cancelled";

/** Money formatter bound to the active UI language. */
export function useMoney() {
  const { i18n } = useTranslation();
  const locale = i18n.language.startsWith("ar") ? "ar" : "en";
  return (amount: number | string | null | undefined, currency = "SYP") => {
    const value = Number(amount ?? 0);
    try {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      return `${value.toFixed(2)} ${currency}`;
    }
  };
}

/** Badge variant per invoice status, so status colour is consistent everywhere. */
export function invoiceStatusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "paid") return "default";
  if (status === "overdue" || status === "cancelled") return "destructive";
  if (status === "partial" || status === "issued" || status === "sent") return "secondary";
  return "outline";
}

/** Active fee catalogue entries, used to prefill invoice lines. */
export function useFeeItems() {
  return useQuery({
    queryKey: ["fee-items"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fee_items")
        .select("id, code, name_ar, name_en, category, default_amount, currency, is_active")
        .eq("is_active", true)
        .order("code")
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
}
