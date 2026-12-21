import { describe, expect, it } from "vitest";
import {
  addDays,
  displayStatus,
  formatMoney,
  invoiceTotals,
  nextInvoiceNumber,
  summarize,
  toMinor,
  validateDraft,
  type Invoice,
  type InvoiceDraft,
} from "./invoice";

describe("money", () => {
  it("parses amounts into minor units without float drift", () => {
    expect(toMinor("1250.5")).toBe(125050);
    expect(toMinor("1,250.50")).toBe(125050);
    expect(toMinor("0.1")).toBe(10);
    expect(toMinor("19.99")).toBe(1999);
    expect(toMinor(" 300 ")).toBe(30000);
  });

  it("rejects things that are not amounts", () => {
    expect(toMinor("")).toBeNull();
    expect(toMinor("-5")).toBeNull();
    expect(toMinor("1.234")).toBeNull();
    expect(toMinor("abc")).toBeNull();
  });

  it("formats with the currency code", () => {
    expect(formatMoney(125050, "USD")).toContain("1,250.50");
    expect(formatMoney(125050, "USD")).toContain("USD");
    expect(formatMoney(15000000, "PKR")).toContain("PKR");
    expect(formatMoney(15000000, "PKR")).toContain("150,000.00");
  });
});

describe("totals", () => {
  it("adds lines, quantities and tax", () => {
    const items = [
      { quantity: 2, unit_price_minor: 5000 },
      { quantity: 1.5, unit_price_minor: 3333 },
    ];
    expect(invoiceTotals(items, 0)).toEqual({ subtotal: 15000, tax: 0, total: 15000 });
    expect(invoiceTotals(items, 16)).toEqual({ subtotal: 15000, tax: 2400, total: 17400 });
  });

  it("rounds tax to the nearest minor unit", () => {
    expect(invoiceTotals([{ quantity: 1, unit_price_minor: 999 }], 17).tax).toBe(170);
  });
});

describe("status", () => {
  const sent = { status: "sent" as const, due_date: "2026-12-10" };
  it("treats a sent invoice past its due date as overdue", () => {
    expect(displayStatus(sent, "2026-12-11")).toBe("overdue");
  });
  it("is not overdue on the due date itself", () => {
    expect(displayStatus(sent, "2026-12-10")).toBe("sent");
  });
  it("never marks paid, draft or cancelled invoices overdue", () => {
    expect(displayStatus({ status: "paid", due_date: "2026-01-01" }, "2026-12-20")).toBe("paid");
    expect(displayStatus({ status: "draft", due_date: "2026-01-01" }, "2026-12-20")).toBe("draft");
    expect(displayStatus({ status: "cancelled", due_date: "2026-01-01" }, "2026-12-20")).toBe("cancelled");
  });
});

describe("numbering", () => {
  it("continues the series for this prefix and year", () => {
    expect(nextInvoiceNumber(["INV-2026-001", "INV-2026-007", "INV-2025-044"], "INV", 2026)).toBe("INV-2026-008");
  });
  it("starts a new year at 001", () => {
    expect(nextInvoiceNumber(["INV-2026-120"], "INV", 2027)).toBe("INV-2027-001");
  });
  it("ignores other prefixes and odd numbers", () => {
    expect(nextInvoiceNumber(["QA-2026-050", "INV-2026-draft"], "inv", 2026)).toBe("INV-2026-001");
  });
  it("continues a plain number series such as 000136 when there is no prefix", () => {
    expect(nextInvoiceNumber(["000136", "SAMPLE-001"], "", 2026)).toBe("000137");
    expect(nextInvoiceNumber(["000136", "000140", "000099"], " ", 2026)).toBe("000141");
  });
  it("starts plain numbers at 000001 and keeps longer widths", () => {
    expect(nextInvoiceNumber(["SAMPLE-001"], "", 2026)).toBe("000001");
    expect(nextInvoiceNumber(["0000999"], "", 2026)).toBe("0001000");
  });
  it("adds days across a month end", () => {
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
  });
});

describe("dashboard summary", () => {
  const invoice = (over: Partial<Invoice>): Invoice => ({
    id: Math.random().toString(),
    customer_id: "c",
    number: "n",
    issue_date: "2026-12-01",
    due_date: "2026-12-15",
    currency: "USD",
    tax_rate: 0,
    status: "sent",
    paid_on: null,
    notes: "",
    invoice_items: [{ position: 0, description: "Work", quantity: 1, unit_price_minor: 10000 }],
    ...over,
  });

  it("keeps currencies apart and counts overdue in outstanding", () => {
    const summary = summarize(
      [
        invoice({ due_date: "2026-12-31" }),
        invoice({ due_date: "2026-12-10" }),
        invoice({ currency: "PKR", due_date: "2026-12-10" }),
        invoice({ status: "paid", paid_on: "2026-12-05" }),
        invoice({ status: "paid", paid_on: "2026-11-30" }),
        invoice({ status: "draft" }),
      ],
      "2026-12-20",
    );
    expect(summary.outstanding).toEqual({ USD: 20000, PKR: 10000 });
    expect(summary.overdue).toEqual({ USD: 10000, PKR: 10000 });
    expect(summary.paidThisMonth).toEqual({ USD: 10000 });
    expect(summary.counts).toEqual({ draft: 1, sent: 1, overdue: 2, paid: 2, cancelled: 0 });
  });
});

describe("form checks", () => {
  const good: InvoiceDraft = {
    customer_id: "c1",
    number: " INV-2026-001 ",
    issue_date: "2026-12-20",
    due_date: "2027-01-03",
    currency: "PKR",
    tax_rate: "16",
    notes: "",
    items: [
      { description: "Website build", quantity: "1", unit_price: "150,000" },
      { description: "", quantity: "1", unit_price: "" },
    ],
  };

  it("accepts a good invoice and drops blank lines", () => {
    const { errors, value } = validateDraft(good);
    expect(errors).toEqual([]);
    expect(value.number).toBe("INV-2026-001");
    expect(value.items).toEqual([{ position: 0, description: "Website build", quantity: 1, unit_price_minor: 15000000 }]);
  });

  it("explains what is wrong", () => {
    const { errors } = validateDraft({
      ...good,
      customer_id: "",
      due_date: "2026-12-01",
      tax_rate: "150",
      items: [{ description: "Design", quantity: "0", unit_price: "abc" }],
    });
    expect(errors).toEqual([
      "Pick a customer.",
      "The due date can't be before the issue date.",
      "Tax must be between 0 and 100 percent.",
      "Line 1 needs a quantity above 0.",
      "Line 1 has a price that isn't a number.",
    ]);
  });

  it("needs at least one line", () => {
    expect(validateDraft({ ...good, items: [] }).errors).toEqual(["Add at least one line."]);
  });
});
