"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Loader2,
  Minus,
  PackageSearch,
  Plus,
  ScanBarcode,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { createSale } from "@/lib/actions/sales";
import { quickAddCustomer, searchCustomers } from "@/lib/actions/catalog";
import { PAYMENT_METHODS } from "@/lib/constants";
import { useMoney } from "@/components/settings-context";

export type PosProduct = {
  id: number;
  name: string;
  brand: string;
  category: string;
  sku: string;
  barcode: string;
  price: number;
  qty: number;
};

type Line = { key: string; productId: number | null; name: string; price: number; qty: number; max: number | null };
type Customer = { id: number; name: string } | null;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function PosClient({
  branch,
  products,
  canOverridePrice,
  maxCashierDiscount,
  taxRate,
  pricesIncludeTax,
}: {
  branch: { id: number; name: string };
  products: PosProduct[];
  canOverridePrice: boolean;
  maxCashierDiscount: number;
  taxRate: number;
  pricesIncludeTax: boolean;
}) {
  const router = useRouter();
  const money = useMoney();
  const storeKey = `mt-cart-${branch.id}`;

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [cart, setCart] = useState<Line[]>([]);
  const [discMode, setDiscMode] = useState<"pct" | "amt">("pct");
  const [discVal, setDiscVal] = useState("");
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>("Cash");
  const [tendered, setTendered] = useState("");
  const [customer, setCustomer] = useState<Customer>(null);
  const [note, setNote] = useState("");
  const [sheet, setSheet] = useState(false);
  const [custom, setCustom] = useState(false);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const loaded = useRef(false);

  // restore / persist the cart so a refresh or dropped signal doesn't lose a sale
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) setCart(JSON.parse(raw));
    } catch {}
    loaded.current = true;
  }, [storeKey]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      if (cart.length) localStorage.setItem(storeKey, JSON.stringify(cart));
      else localStorage.removeItem(storeKey);
    } catch {}
  }, [cart, storeKey]);

  const flash = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(""), 2200);
  }, []);

  const categories = useMemo(() => ["All", ...Array.from(new Set(products.map((p) => p.category))).sort()], [products]);

  const shown = useMemo(() => {
    const t = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (category === "All" || p.category === category) &&
        (!t || p.name.toLowerCase().includes(t) || p.brand.toLowerCase().includes(t) || p.sku.toLowerCase().includes(t) || p.barcode.includes(t)),
    );
  }, [products, query, category]);

  function addProduct(p: PosProduct) {
    setError("");
    setCart((c) => {
      const i = c.findIndex((l) => l.productId === p.id);
      if (i >= 0) {
        if (c[i].qty >= p.qty) {
          flash(`Only ${p.qty} in stock`);
          return c;
        }
        return c.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      }
      if (p.qty < 1) {
        flash("Out of stock at this branch");
        return c;
      }
      return [...c, { key: `p${p.id}`, productId: p.id, name: p.name, price: p.price, qty: 1, max: p.qty }];
    });
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const t = query.trim().toLowerCase();
    if (!t) return;
    const exact = products.find((p) => p.barcode === query.trim() || p.sku.toLowerCase() === t);
    const pick = exact ?? (shown.length === 1 ? shown[0] : undefined);
    if (pick) {
      addProduct(pick);
      setQuery("");
    } else flash(shown.length ? "Tap the item you want" : "No match for that code");
  }

  function setQty(key: string, qty: number) {
    setCart((c) =>
      c.flatMap((l) => {
        if (l.key !== key) return [l];
        if (qty <= 0) return [];
        if (l.max != null && qty > l.max) {
          flash(`Only ${l.max} in stock`);
          return [l];
        }
        return [{ ...l, qty }];
      }),
    );
  }

  // totals (the server recomputes these; this is only the preview)
  const subtotal = r2(cart.reduce((s, l) => s + l.price * l.qty, 0));
  const dv = Math.max(0, parseFloat(discVal) || 0);
  const discount = r2(Math.min(subtotal, discMode === "pct" ? (subtotal * Math.min(dv, 100)) / 100 : dv));
  const taxable = r2(subtotal - discount);
  const rate = taxRate / 100;
  const tax = pricesIncludeTax ? r2(taxable - taxable / (1 + rate)) : r2(taxable * rate);
  const total = pricesIncludeTax ? taxable : r2(taxable + tax);
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const cash = parseFloat(tendered) || 0;
  const change = method === "Cash" && cash > total ? r2(cash - total) : 0;
  const discPct = subtotal > 0 ? (discount / subtotal) * 100 : 0;
  const overLimit = discPct > maxCashierDiscount + 1e-9;
  const shortCash = method === "Cash" && tendered !== "" && cash + 1e-9 < total;

  const quick = useMemo(() => {
    const set = new Set<number>();
    for (const step of [5, 10, 50, 100, 500]) {
      const v = Math.ceil(total / step) * step;
      if (v > total) set.add(v);
    }
    return [...set].slice(0, 3);
  }, [total]);

  async function charge() {
    setError("");
    if (!cart.length) return;
    if (overLimit) return setError(`Cashiers can give up to ${maxCashierDiscount}% off.`);
    if (shortCash) return setError("The cash received is less than the total.");
    setBusy(true);
    const res = await createSale({
      branchId: branch.id,
      items: cart.map((l) => ({ productId: l.productId, name: l.name, qty: l.qty, unitPrice: l.price })),
      discount,
      paymentMethod: method,
      tendered: method === "Cash" ? cash : total,
      customerId: customer?.id ?? null,
      customerName: customer?.name ?? "",
      note,
    });
    if (res.ok) {
      try {
        localStorage.removeItem(storeKey);
      } catch {}
      router.push(`/sales/${res.saleId}?new=1${change > 0 ? `&change=${change}` : ""}`);
    } else {
      setBusy(false);
      setError(res.error);
    }
  }

  const tape = (
    <div className="tape flex max-h-full min-h-0 flex-col px-5 pb-10 pt-8">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-display text-xl font-semibold">Current sale</h2>
        <span className="tape-muted text-xs">{branch.name}</span>
      </div>

      {cart.length === 0 ? (
        <div className="tape-muted flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center text-sm">
          <ShoppingBag size={26} />
          <p>Nothing here yet.</p>
          <p>Tap an item, or scan a barcode.</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <ul>
            {cart.map((l) => (
              <li key={l.key} className="tape-rule py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold leading-snug">{l.name}</p>
                  <button onClick={() => setQty(l.key, 0)} className="tape-muted -mr-1 grid size-7 shrink-0 place-items-center rounded-lg hover:bg-black/5" aria-label={`Remove ${l.name}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button className="btn btn-quiet btn-sm btn-icon" onClick={() => setQty(l.key, l.qty - 1)} aria-label="Fewer">
                      <Minus size={14} />
                    </button>
                    <input
                      inputMode="numeric"
                      aria-label="Quantity"
                      className="input tnum !min-h-8 !w-12 !px-1 text-center !text-[16px] font-semibold md:!text-sm"
                      value={l.qty}
                      onChange={(e) => {
                        const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                        if (Number.isFinite(n)) setQty(l.key, n);
                      }}
                    />
                    <button className="btn btn-quiet btn-sm btn-icon" onClick={() => setQty(l.key, l.qty + 1)} aria-label="More">
                      <Plus size={14} />
                    </button>
                  </div>
                  <div className="tnum text-right text-sm">
                    {canOverridePrice || l.productId == null ? (
                      <label className="tape-muted mr-2 inline-flex items-center gap-1 text-xs">
                        @
                        <input
                          inputMode="decimal"
                          aria-label="Unit price"
                          className="input tnum !min-h-7 !w-20 !px-1.5 text-right !text-[16px] md:!text-xs"
                          value={l.price}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            setCart((c) => c.map((x) => (x.key === l.key ? { ...x, price: Number.isFinite(v) && v >= 0 ? v : 0 } : x)));
                          }}
                        />
                      </label>
                    ) : (
                      <span className="tape-muted mr-2 text-xs">@ {money(l.price)}</span>
                    )}
                    <b>{money(l.price * l.qty)}</b>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="tape-rule mt-1 space-y-3 pt-4">
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <div>
                <span className="label !text-[inherit] opacity-60">Discount</span>
                <input inputMode="decimal" className="input tnum" placeholder="0" value={discVal} onChange={(e) => setDiscVal(e.target.value)} />
              </div>
              <div className="flex items-end gap-1">
                <button className="chip" aria-pressed={discMode === "pct"} onClick={() => setDiscMode("pct")}>
                  %
                </button>
                <button className="chip" aria-pressed={discMode === "amt"} onClick={() => setDiscMode("amt")}>
                  Amount
                </button>
              </div>
            </div>
            {overLimit ? <p className="text-xs font-semibold text-rose">Over your {maxCashierDiscount}% limit. Ask a manager.</p> : null}

            <div>
              <span className="label !text-[inherit] opacity-60">Customer</span>
              {customer ? (
                <div className="flex items-center justify-between rounded-xl border border-black/15 px-3 py-2 text-sm">
                  <b className="truncate">{customer.name}</b>
                  <button onClick={() => setCustomer(null)} className="tape-muted" aria-label="Remove customer">
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <button className="btn btn-quiet w-full !bg-transparent" onClick={() => setPicker(true)}>
                  <UserPlus size={16} /> Add customer (optional)
                </button>
              )}
            </div>

            <div>
              <span className="label !text-[inherit] opacity-60">Payment</span>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_METHODS.map((m) => (
                  <button key={m} className="chip" aria-pressed={method === m} onClick={() => setMethod(m)}>
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {method === "Cash" ? (
              <div>
                <span className="label !text-[inherit] opacity-60">Cash received</span>
                <input inputMode="decimal" className="input tnum" placeholder={total.toFixed(2)} value={tendered} onChange={(e) => setTendered(e.target.value)} />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button className="chip" onClick={() => setTendered(total.toFixed(2))}>
                    Exact
                  </button>
                  {quick.map((v) => (
                    <button key={v} className="chip tnum" onClick={() => setTendered(v.toFixed(2))}>
                      {money(v)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <input className="input" placeholder="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </div>

        </div>
      )}


      {cart.length ? (
        <div className="tape-rule mt-3 shrink-0 space-y-1 pt-3 text-sm">
          <Row label="Subtotal" value={money(subtotal)} />
          {discount > 0 ? <Row label="Discount" value={`− ${money(discount)}`} /> : null}
          {taxRate > 0 ? <Row label={pricesIncludeTax ? `Includes tax ${taxRate}%` : `Tax ${taxRate}%`} value={money(tax)} /> : null}
          <div className="tnum flex items-baseline justify-between pt-1 font-display text-2xl font-semibold">
            <span>Total</span>
            <span>{money(total)}</span>
          </div>
          {change > 0 ? <Row label="Change due" value={money(change)} strong /> : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-rose-soft px-3 py-2 text-sm text-rose">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      ) : null}

      {cart.length ? (
        <div className="mt-4 flex gap-2">
          <button className="btn btn-quiet btn-lg !bg-transparent" onClick={() => confirm("Clear this sale?") && (setCart([]), setDiscVal(""), setTendered(""), setCustomer(null), setNote(""))}>
            Clear
          </button>
          <button className="btn btn-primary btn-lg flex-1" disabled={busy || overLimit} onClick={charge}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : null}
            Charge {money(total)}
          </button>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_24.5rem]">
        <section className="min-w-0">
          <div className="mb-3 flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input !pl-10 !pr-11"
                placeholder="Search, or scan a barcode"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKey}
                enterKeyHint="search"
                autoComplete="off"
                aria-label="Search products or scan a barcode"
              />
              <ScanBarcode size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            </div>
            <button className="btn btn-quiet" onClick={() => setCustom(true)}>
              <Plus size={16} /> <span className="hidden sm:inline">Custom item</span>
              <span className="sm:hidden">Custom</span>
            </button>
          </div>

          <div className="scroll-hide -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
            {categories.map((c) => (
              <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="panel flex flex-col items-center gap-2 px-6 py-14 text-center">
              <PackageSearch size={28} className="text-muted" />
              <p className="font-display text-lg font-semibold">{products.length ? "Nothing matches that" : "No products yet"}</p>
              <p className="text-sm text-muted">{products.length ? "Try a different word or category." : "Add products under Products, then come back to sell."}</p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {shown.map((p) => {
                const inCart = cart.find((l) => l.productId === p.id)?.qty ?? 0;
                const out = p.qty < 1;
                return (
                  <li key={p.id}>
                    <button
                      onClick={() => addProduct(p)}
                      disabled={out}
                      className="relative flex h-full min-h-[7.4rem] w-full flex-col justify-between rounded-[0.9rem] border border-line bg-surface p-3 text-left transition-colors hover:border-primary disabled:opacity-55 disabled:hover:border-line"
                    >
                      {inCart ? (
                        <span className="tnum absolute right-2 top-2 grid min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-fg">{inCart}</span>
                      ) : null}
                      <span>
                        <span className="block pr-6 text-[0.9rem] font-semibold leading-snug [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:3] overflow-hidden">{p.name}</span>
                        <span className="mt-0.5 block truncate text-xs text-muted">{p.brand || p.category}</span>
                      </span>
                      <span className="mt-2 flex items-end justify-between gap-2">
                        <span className="tnum font-display text-lg font-semibold">{money(p.price)}</span>
                        <span className="flex items-center gap-1.5 text-xs text-muted">
                          <span className={`led ${out ? "led-rose" : p.qty <= 3 ? "led-amber" : "led-mint"}`} />
                          {out ? "Out" : p.qty}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="sticky top-6 hidden max-h-[calc(100dvh-3rem)] lg:flex">
          <div className="flex w-full flex-col drop-shadow-[0_10px_24px_rgba(13,23,48,0.18)]">{tape}</div>
        </aside>
      </div>

      {/* phone: cart bar + full-screen tape */}
      {cart.length > 0 && !sheet ? (
        <button
          onClick={() => setSheet(true)}
          className="floating pop-in fixed inset-x-4 bottom-[4.9rem] z-20 flex h-14 items-center justify-between rounded-2xl bg-fg px-5 text-bg lg:hidden"
        >
          <span className="flex items-center gap-2.5 font-semibold">
            <ShoppingBag size={20} />
            <span className="tnum">{count}</span> {count === 1 ? "item" : "items"}
          </span>
          <span className="tnum font-display text-lg font-semibold">{money(total)}</span>
        </button>
      ) : null}

      {sheet ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-[rgb(7_13_29/0.6)] lg:hidden" role="dialog" aria-modal="true" aria-label="Current sale">
          <button className="h-10 shrink-0" aria-label="Close cart" onClick={() => setSheet(false)} />
          <div className="pop-in relative flex min-h-0 flex-1 flex-col">
            <button className="btn btn-quiet btn-icon floating absolute right-3 top-0 z-10 !rounded-full" onClick={() => setSheet(false)} aria-label="Close cart">
              <X size={18} />
            </button>
            <div className="safe-bottom flex min-h-0 flex-1 flex-col">{tape}</div>
          </div>
        </div>
      ) : null}

      {custom ? <CustomItem onClose={() => setCustom(false)} onAdd={(l) => { setCart((c) => [...c, l]); setCustom(false); }} /> : null}
      {picker ? <CustomerPicker onClose={() => setPicker(false)} onPick={(c) => { setCustomer(c); setPicker(false); }} /> : null}

      {toast ? (
        <div role="status" className="floating pop-in fixed left-1/2 top-20 z-[60] -translate-x-1/2 rounded-full bg-fg px-4 py-2 text-sm font-semibold text-bg">
          {toast}
        </div>
      ) : null}
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`tnum flex justify-between ${strong ? "font-semibold" : "tape-muted"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[rgb(7_13_29/0.55)] p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0" aria-label="Close" onClick={onClose} tabIndex={-1} />
      <div className="pop-in panel floating safe-bottom relative w-full max-w-md rounded-b-none p-5 sm:rounded-b-[0.9rem]">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-semibold">{title}</h3>
          <button className="btn btn-quiet btn-icon btn-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CustomItem({ onClose, onAdd }: { onClose: () => void; onAdd: (l: Line) => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");
  const [err, setErr] = useState("");
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = parseFloat(price);
    const n = parseInt(qty, 10);
    if (!name.trim()) return setErr("Describe what you're charging for.");
    if (!(p > 0)) return setErr("Enter a price above zero.");
    if (!(n >= 1)) return setErr("Enter a quantity of at least 1.");
    onAdd({ key: `c${Date.now()}`, productId: null, name: name.trim(), price: p, qty: n, max: null });
  }
  return (
    <Modal title="Custom item" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-muted">For labour, one-off parts or anything not in your product list.</p>
        <label className="block">
          <span className="label">Description</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Screen replacement, labour" autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Price</span>
            <input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Quantity</span>
            <input className="input" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
          </label>
        </div>
        {err ? <p role="alert" className="text-sm text-rose">{err}</p> : null}
        <button className="btn btn-primary btn-lg w-full">Add to sale</button>
      </form>
    </Modal>
  );
}

function CustomerPicker({ onClose, onPick }: { onClose: () => void; onPick: (c: { id: number; name: string }) => void }) {
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<{ id: number; name: string; phone: string }[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      searchCustomers(term).then((r) => live && setRows(r)).catch(() => {});
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [term]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const res = await quickAddCustomer(name, phone);
    if (res && "id" in res) onPick({ id: res.id, name: res.name });
    else setErr((res as { error?: string }).error ?? "Couldn't add the customer.");
  }

  return (
    <Modal title="Customer" onClose={onClose}>
      {adding ? (
        <form onSubmit={add} className="space-y-3">
          <label className="block">
            <span className="label">Name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <label className="block">
            <span className="label">Phone</span>
            <input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {err ? <p role="alert" className="text-sm text-rose">{err}</p> : null}
          <div className="flex gap-2">
            <button type="button" className="btn btn-quiet" onClick={() => setAdding(false)}>
              Back
            </button>
            <button className="btn btn-primary flex-1">Save and use</button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <input className="input" placeholder="Search by name or phone" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus />
          <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {rows.length === 0 ? <li className="px-3 py-4 text-center text-sm text-muted">No customers found.</li> : null}
            {rows.map((c) => (
              <li key={c.id}>
                <button className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-surface2" onClick={() => onPick({ id: c.id, name: c.name })}>
                  <b>{c.name}</b>
                  <span className="text-muted">{c.phone}</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="btn btn-quiet w-full" onClick={() => { setAdding(true); setName(term); }}>
            <UserPlus size={16} /> New customer
          </button>
        </div>
      )}
    </Modal>
  );
}
