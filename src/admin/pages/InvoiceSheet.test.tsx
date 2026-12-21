import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BusinessProfile, Invoice } from "../lib/invoice";
import { InvoiceSheet } from "./InvoiceSheet";

const profile: BusinessProfile = {
  business_name: "Quick Gem Solutions",
  email: "billing@example.com",
  phone: "+92 300 0000000",
  address: "Lahore, Pakistan",
  payment_details: "Bank transfer details here",
  invoice_prefix: "",
  default_currency: "USD",
  default_tax_rate: 0,
};

const invoice = (over: Partial<Invoice> = {}): Invoice => ({
  id: "i1",
  customer_id: "c1",
  number: "000137",
  issue_date: "2026-07-10",
  due_date: "2026-07-24",
  currency: "USD",
  tax_rate: 0,
  status: "sent",
  paid_on: null,
  notes: "Thank you",
  invoice_items: [{ id: "a", position: 0, description: "Software Development Services", quantity: 1, unit_price_minor: 825000 }],
  customers: { id: "c1", name: "Joel", company: "Spectra Health" },
  ...over,
});

// Intl puts a no-break space between the currency code and the amount.
const pick = (html: string, testId: string) =>
  html.match(new RegExp(`data-testid="${testId}"[^>]*>([^<]*)<`))?.[1]?.replace(/\u00a0/g, " ");

describe("printable invoice", () => {
  it("shows zero tax at 0%, unlike the old template that showed the subtotal as tax", () => {
    const html = renderToStaticMarkup(<InvoiceSheet invoice={invoice()} status="sent" profile={profile} />);
    expect(pick(html, "total-tax")).toBe("USD 0.00");
    expect(pick(html, "balance-due")).toBe("USD 8,250.00");
    expect(html).toContain("0.00%");
  });

  it("adds tax to the balance when there is a rate", () => {
    const html = renderToStaticMarkup(<InvoiceSheet invoice={invoice({ tax_rate: 16 })} status="sent" profile={profile} />);
    expect(pick(html, "total-tax")).toBe("USD 1,320.00");
    expect(pick(html, "balance-due")).toBe("USD 9,570.00");
  });

  it("uses the Quick Gem orange and shows the business, number, dates and customer", () => {
    const html = renderToStaticMarkup(<InvoiceSheet invoice={invoice()} status="sent" profile={profile} />);
    expect(html).toContain("bg-[#ff5a24]");
    expect(html).toContain("Quick Gem Solutions");
    expect(html).toContain("000137");
    expect(html).toContain("10 July 2026");
    expect(html).toContain("Joel");
    expect(html).toContain("Bank transfer details here");
  });

  it("says amount paid on a paid invoice", () => {
    const html = renderToStaticMarkup(<InvoiceSheet invoice={invoice({ status: "paid" })} status="paid" profile={profile} />);
    expect(html).toContain("Amount paid");
    expect(html).toContain("PAID");
  });
});
