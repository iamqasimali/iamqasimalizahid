// Pure invoice logic: money, totals, status and numbering. No network, so it is unit-tested.

export const CURRENCIES = ["USD", "PKR", "EUR", "GBP", "AED", "SAR", "CAD", "AUD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const STORED_STATUSES = ["draft", "sent", "paid", "cancelled"] as const;
export type StoredStatus = (typeof STORED_STATUSES)[number];
export type DisplayStatus = StoredStatus | "overdue";

export type Customer = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  created_at?: string;
};

export type InvoiceItem = {
  id?: string;
  position: number;
  description: string;
  quantity: number;
  unit_price_minor: number;
};

export type Invoice = {
  id: string;
  customer_id: string;
  number: string;
  issue_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  currency: Currency;
  tax_rate: number;
  status: StoredStatus;
  paid_on: string | null;
  notes: string;
  invoice_items?: InvoiceItem[];
  customers?: Pick<Customer, "id" | "name" | "company"> | null;
};

export type BusinessProfile = {
  business_name: string;
  email: string;
  phone: string;
  address: string;
  payment_details: string;
  invoice_prefix: string;
  default_currency: Currency;
  default_tax_rate: number;
};

export const emptyProfile: BusinessProfile = {
  business_name: "",
  email: "",
  phone: "",
  address: "",
  payment_details: "",
  invoice_prefix: "INV",
  default_currency: "USD",
  default_tax_rate: 0,
};

/** "1,250.50" or "1250.5" -> 125050. Returns null for anything that is not a non-negative amount. */
export const toMinor = (input: string | number): number | null => {
  const text = String(input).replace(/,/g, "").trim();
  if (!/^\d+(\.\d{0,2})?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
};

/** 125050 -> "1250.50", for putting an amount back into an input box. */
export const minorToInput = (minor: number) => (minor / 100).toFixed(2);

export const formatMoney = (minor: number, currency: Currency) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    // Always two decimals, so PKR keeps its paisa instead of being rounded away.
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);

export const lineTotal = (item: Pick<InvoiceItem, "quantity" | "unit_price_minor">) =>
  Math.round(item.quantity * item.unit_price_minor);

export const invoiceTotals = (items: Pick<InvoiceItem, "quantity" | "unit_price_minor">[], taxRate: number) => {
  const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const tax = Math.round((subtotal * taxRate) / 100);
  return { subtotal, tax, total: subtotal + tax };
};

/** Today's date as YYYY-MM-DD in the browser's own time zone. */
export const today = (now = new Date()) => {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

export const addDays = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** Overdue is a sent invoice past its due date. It is worked out, never stored, so it can't go stale. */
export const displayStatus = (invoice: Pick<Invoice, "status" | "due_date">, onDate = today()): DisplayStatus =>
  invoice.status === "sent" && invoice.due_date < onDate ? "overdue" : invoice.status;

/**
 * The next invoice number.
 * - With a prefix such as "INV": the "INV-2026-001" series, per prefix and year.
 * - With no prefix: plain numbers such as 000137, one more than the highest plain number so far,
 *   keeping the same number of digits (at least 6), so an old series like 000136 carries on.
 */
export const nextInvoiceNumber = (existing: string[], prefix: string, year: number) => {
  const clean = prefix.trim().toUpperCase();
  if (!clean) {
    const plain = existing.map((number) => number.trim()).filter((number) => /^\d+$/.test(number));
    const highest = plain.reduce((max, number) => Math.max(max, Number(number)), 0);
    const width = Math.max(6, ...plain.map((number) => number.length));
    return String(highest + 1).padStart(width, "0");
  }
  const stem = `${clean}-${year}-`;
  const highest = existing
    .filter((number) => number.startsWith(stem))
    .map((number) => Number(number.slice(stem.length)))
    .filter((n) => Number.isInteger(n) && n > 0)
    .reduce((max, n) => Math.max(max, n), 0);
  return `${stem}${String(highest + 1).padStart(3, "0")}`;
};

export type TotalsByCurrency = Partial<Record<Currency, number>>;

const add = (bucket: TotalsByCurrency, currency: Currency, amount: number) => {
  bucket[currency] = (bucket[currency] ?? 0) + amount;
};

/** Dashboard figures. Amounts stay split by currency, because PKR and USD can't be added together. */
export const summarize = (invoices: Invoice[], onDate = today()) => {
  const outstanding: TotalsByCurrency = {};
  const overdue: TotalsByCurrency = {};
  const paidThisMonth: TotalsByCurrency = {};
  const month = onDate.slice(0, 7);
  const counts: Record<DisplayStatus, number> = { draft: 0, sent: 0, overdue: 0, paid: 0, cancelled: 0 };

  for (const invoice of invoices) {
    const status = displayStatus(invoice, onDate);
    counts[status] += 1;
    const { total } = invoiceTotals(invoice.invoice_items ?? [], invoice.tax_rate);
    if (status === "sent" || status === "overdue") add(outstanding, invoice.currency, total);
    if (status === "overdue") add(overdue, invoice.currency, total);
    if (status === "paid" && (invoice.paid_on ?? "").startsWith(month)) add(paidThisMonth, invoice.currency, total);
  }

  return { outstanding, overdue, paidThisMonth, counts };
};

export type InvoiceDraft = {
  customer_id: string;
  number: string;
  issue_date: string;
  due_date: string;
  currency: Currency;
  tax_rate: string;
  notes: string;
  items: { description: string; quantity: string; unit_price: string }[];
};

/** Checks a form before saving. Returns the clean values, or a list of problems in plain words. */
export const validateDraft = (draft: InvoiceDraft) => {
  const errors: string[] = [];
  if (!draft.customer_id) errors.push("Pick a customer.");
  if (!draft.number.trim()) errors.push("Give the invoice a number.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.issue_date)) errors.push("Set the issue date.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.due_date)) errors.push("Set the due date.");
  else if (draft.due_date < draft.issue_date) errors.push("The due date can't be before the issue date.");
  if (!CURRENCIES.includes(draft.currency)) errors.push("Pick a currency.");
  const taxRate = Number(draft.tax_rate || 0);
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) errors.push("Tax must be between 0 and 100 percent.");

  const items: InvoiceItem[] = [];
  draft.items.forEach((row, index) => {
    const blank = !row.description.trim() && !row.unit_price.trim();
    if (blank) return;
    const quantity = Number(row.quantity);
    const unit = toMinor(row.unit_price);
    if (!row.description.trim()) errors.push(`Line ${index + 1} needs a description.`);
    if (!Number.isFinite(quantity) || quantity <= 0) errors.push(`Line ${index + 1} needs a quantity above 0.`);
    if (unit === null) errors.push(`Line ${index + 1} has a price that isn't a number.`);
    if (row.description.trim() && quantity > 0 && unit !== null) {
      items.push({
        position: items.length,
        description: row.description.trim(),
        quantity: Math.round(quantity * 100) / 100,
        unit_price_minor: unit,
      });
    }
  });
  if (items.length === 0 && errors.length === 0) errors.push("Add at least one line.");

  return {
    errors,
    value: {
      customer_id: draft.customer_id,
      number: draft.number.trim(),
      issue_date: draft.issue_date,
      due_date: draft.due_date,
      currency: draft.currency,
      tax_rate: Math.round(taxRate * 100) / 100,
      notes: draft.notes.trim(),
      items,
    },
  };
};
