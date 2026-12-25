export type ReceiptData = {
  shopName: string;
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  id: number;
  when: string;
  customer: string;
  cashier: string;
  payment: string;
  items: { name: string; qty: number; unit_price: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  tendered: number;
  note: string;
  footer: string;
  voided: boolean;
};

/** Plain-text receipt for WhatsApp / SMS / email sharing. */
export function receiptText(r: ReceiptData, money: (n: number) => string): string {
  const L: string[] = [];
  L.push(r.shopName.toUpperCase());
  L.push(r.branchName);
  if (r.branchAddress) L.push(r.branchAddress);
  if (r.branchPhone) L.push(`Tel ${r.branchPhone}`);
  L.push("--------------------------");
  L.push(`Receipt #${r.id}${r.voided ? " (VOIDED)" : ""}`);
  L.push(r.when);
  if (r.customer) L.push(`Customer: ${r.customer}`);
  L.push("--------------------------");
  for (const i of r.items) {
    L.push(i.name);
    L.push(`  ${i.qty} × ${money(i.unit_price)} = ${money(i.qty * i.unit_price)}`);
  }
  L.push("--------------------------");
  if (r.discount > 0) {
    L.push(`Subtotal ${money(r.subtotal)}`);
    L.push(`Discount −${money(r.discount)}`);
  }
  if (r.tax > 0) L.push(`Tax ${money(r.tax)}`);
  L.push(`TOTAL ${money(r.total)}`);
  L.push(`Paid by ${r.payment}`);
  if (r.payment === "Cash" && r.tendered > r.total) {
    L.push(`Cash ${money(r.tendered)} · Change ${money(r.tendered - r.total)}`);
  }
  if (r.note) L.push(r.note);
  if (r.footer) {
    L.push("--------------------------");
    L.push(r.footer);
  }
  return L.join("\n");
}
