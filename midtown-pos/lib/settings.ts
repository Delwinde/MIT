import { cache } from "react";
import { q } from "./db";
import { defaults } from "./env";

export type Settings = {
  shopName: string;
  currency: string;
  timezone: string;
  taxRate: number;
  pricesIncludeTax: boolean;
  receiptFooter: string;
  maxCashierDiscount: number;
  warrantyNote: string;
};

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await q<{ key: string; value: string }>("SELECT key, value FROM settings");
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    shopName: m.shop_name || defaults.shopName,
    currency: (m.currency || defaults.currency).toUpperCase(),
    timezone: m.timezone || defaults.timezone,
    taxRate: Number(m.tax_rate ?? defaults.taxRate) || 0,
    pricesIncludeTax: m.prices_include_tax === "true",
    receiptFooter: m.receipt_footer ?? "",
    maxCashierDiscount: Number(m.max_cashier_discount ?? 10) || 0,
    warrantyNote: m.warranty_note ?? "",
  };
});
