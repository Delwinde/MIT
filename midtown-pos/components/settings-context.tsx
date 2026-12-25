"use client";

import { createContext, useContext, useMemo } from "react";
import { moneyFormatter } from "@/lib/format";

type Ctx = { currency: string; timezone: string };
const C = createContext<Ctx>({ currency: "USD", timezone: "UTC" });

export function SettingsProvider({ currency, timezone, children }: Ctx & { children: React.ReactNode }) {
  const v = useMemo(() => ({ currency, timezone }), [currency, timezone]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

export function useMoney() {
  const { currency } = useContext(C);
  return useMemo(() => moneyFormatter(currency), [currency]);
}
