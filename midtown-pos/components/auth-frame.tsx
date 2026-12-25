import type { ReactNode } from "react";

export function AuthFrame({ shopName, title, subtitle, children }: { shopName: string; title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-rail p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 place-items-center rounded-xl bg-primary font-display text-2xl font-bold text-primary-fg">
            M
            <span className="led led-mint absolute -right-1 -top-1 !size-2.5 !shadow-[0_0_0_3px_var(--rail)]" />
          </span>
          <span className="font-display text-xl font-semibold">{shopName}</span>
        </div>

        <div className="relative mx-auto my-10 w-full max-w-sm" aria-hidden>
          <div className="tape floating rotate-[-2.5deg] px-7 pb-12 pt-9 text-[0.92rem]">
            <p className="font-display text-lg font-semibold">Sample receipt</p>
            <div className="tape-rule my-3" />
            {[
              ["Laptop 15.6\" · 8GB / 512GB", "649.00"],
              ["USB-C hub 7-in-1", "39.00"],
              ["Screen repair, labour", "85.00"],
            ].map(([n, p]) => (
              <div key={n} className="tnum flex justify-between gap-4 py-1">
                <span>{n}</span>
                <span>{p}</span>
              </div>
            ))}
            <div className="tape-rule my-3" />
            <div className="tnum flex justify-between font-display text-xl font-semibold">
              <span>Total</span>
              <span>773.00</span>
            </div>
            <p className="tape-muted mt-4 text-xs">Every branch. One till.</p>
          </div>
        </div>

        <p className="max-w-sm text-sm text-white/60">
          Sales, stock and repairs for every branch of your shop, on the counter or on your phone.
        </p>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-primary font-display text-xl font-bold text-primary-fg">M</span>
            <span className="font-display text-lg font-semibold">{shopName}</span>
          </div>
          <h1 className="font-display text-[2rem] font-semibold leading-tight">{title}</h1>
          <p className="mb-7 mt-1.5 text-muted">{subtitle}</p>
          {children}
        </div>
      </section>
    </main>
  );
}
