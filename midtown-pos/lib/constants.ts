export const PAYMENT_METHODS = ["Cash", "Card", "Bank transfer", "Mobile payment"] as const;

export const REPAIR_STATUSES = [
  "Received",
  "Diagnosing",
  "Awaiting parts",
  "In repair",
  "Ready",
  "Collected",
] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const CATEGORIES = [
  "Laptops",
  "Accessories",
  "Converters & Adapters",
  "Storage",
  "Networking",
  "Parts & Components",
  "Other",
];

export const BRANDS = ["HP", "Dell", "Lenovo", "Acer", "Asus", "Apple", "Samsung", "Logitech", "TP-Link", "Generic"];

export type Role = "admin" | "manager" | "cashier";
export const ROLES: Role[] = ["admin", "manager", "cashier"];
export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  manager: "Branch manager",
  cashier: "Cashier",
};
