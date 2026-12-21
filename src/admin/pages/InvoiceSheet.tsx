import { Code2 } from "lucide-react";
import {
  formatMoney,
  invoiceTotals,
  lineTotal,
  type BusinessProfile,
  type Customer,
  type DisplayStatus,
  type Invoice,
} from "../lib/invoice";

// Quick Gem Solutions brand, from quickgemsolutions.com: orange #ff5a24 (hover #e04a1b),
// slate text #1f2937 / #4b5563, light surface #f8fafc, borders #e5e7eb, and its orange code-bracket mark.

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

type Props = {
  invoice: Invoice;
  status: DisplayStatus;
  profile?: BusinessProfile;
  customer?: Customer;
};

/** The printable invoice. The same markup is what the browser's "Save as PDF" turns into a file. */
export const InvoiceSheet = ({ invoice, status, profile, customer }: Props) => {
  const items = invoice.invoice_items ?? [];
  const totals = invoiceTotals(items, invoice.tax_rate);
  const money = (minor: number) => formatMoney(minor, invoice.currency);
  const fromLines = [profile?.address, profile?.email, profile?.phone].filter(Boolean);
  const billName = customer?.name ?? invoice.customers?.name ?? "";
  const billLines = customer ? [customer.company, customer.address, customer.phone, customer.email].filter(Boolean) : [];

  return (
    <article className="invoice-sheet overflow-hidden rounded-card border border-[#e5e7eb] bg-white text-sm text-[#1f2937] print:rounded-none print:border-0">
      <div className="h-3 bg-[#ff5a24]" aria-hidden="true" />

      <header className="flex flex-wrap items-start justify-between gap-8 bg-[#f8fafc] px-8 py-8 md:px-12">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Code2 className="h-8 w-8 shrink-0 text-[#ff5a24]" aria-hidden="true" />
            <p className="text-xl font-bold tracking-tight text-[#0f172a]">{profile?.business_name || "Your business name"}</p>
          </div>
          {fromLines.length > 0 && (
            <p className="mt-3 text-xs leading-relaxed whitespace-pre-line text-[#4b5563]">{fromLines.join("\n")}</p>
          )}
        </div>
        <div className="w-56 text-right">
          <p className="text-3xl font-bold tracking-tight text-[#0f172a]">INVOICE</p>
          <dl className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between gap-3 border-b border-[#ff5a24]/40 pb-1">
              <dt className="font-semibold tracking-wide text-[#4b5563] uppercase">Invoice no.</dt>
              <dd className="font-semibold">{invoice.number}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#ff5a24]/40 pb-1">
              <dt className="font-semibold tracking-wide text-[#4b5563] uppercase">Date</dt>
              <dd>{longDate(invoice.issue_date)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#ff5a24]/40 pb-1">
              <dt className="font-semibold tracking-wide text-[#4b5563] uppercase">Due</dt>
              <dd>{longDate(invoice.due_date)}</dd>
            </div>
          </dl>
          {status === "paid" && (
            <p className="mt-3 inline-block rounded-full border-2 border-emerald-600 px-3 py-0.5 text-xs font-bold tracking-widest text-emerald-700">
              PAID
            </p>
          )}
        </div>
      </header>

      <div className="px-8 pt-8 pb-10 md:px-12">
        <section>
          <p className="text-xs font-semibold tracking-wide text-[#ff5a24] uppercase">Bill to</p>
          <p className="mt-1 font-semibold">{billName}</p>
          {billLines.length > 0 && <p className="whitespace-pre-line text-[#4b5563]">{billLines.join("\n")}</p>}
        </section>

        <table className="mt-8 w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#ff5a24] text-xs tracking-wide text-white uppercase">
              <th className="px-3 py-2 font-semibold">Description</th>
              <th className="w-16 px-3 py-2 text-right font-semibold">Qty</th>
              <th className="w-32 px-3 py-2 text-right font-semibold">Unit price</th>
              <th className="w-36 px-3 py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={item.id ?? item.position} className={`border-b border-[#e5e7eb] ${index % 2 ? "bg-[#f8fafc]" : ""}`}>
                <td className="px-3 py-2.5 whitespace-pre-line">{item.description}</td>
                <td className="px-3 py-2.5 text-right">{item.quantity}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">{money(item.unit_price_minor)}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">{money(lineTotal(item))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-8 grid gap-8 md:grid-cols-[1fr_18rem] print:grid-cols-[1fr_18rem]">
          <div className="space-y-4 text-xs">
            {profile?.payment_details && (
              <div>
                <p className="font-semibold tracking-wide text-[#ff5a24] uppercase">Payment instructions</p>
                <p className="mt-1 leading-relaxed whitespace-pre-line text-[#4b5563]">{profile.payment_details}</p>
              </div>
            )}
            {invoice.notes && (
              <div>
                <p className="font-semibold tracking-wide text-[#ff5a24] uppercase">Remarks</p>
                <p className="mt-1 leading-relaxed whitespace-pre-line text-[#4b5563]">{invoice.notes}</p>
              </div>
            )}
          </div>

          <dl className="space-y-1.5 text-xs" data-testid="totals">
            <div className="flex justify-between border-b border-[#e5e7eb] pb-1.5">
              <dt className="font-semibold tracking-wide text-[#4b5563] uppercase">Subtotal</dt>
              <dd>{money(totals.subtotal)}</dd>
            </div>
            <div className="flex justify-between border-b border-[#e5e7eb] pb-1.5">
              <dt className="font-semibold tracking-wide text-[#4b5563] uppercase">Tax rate</dt>
              <dd>{invoice.tax_rate.toFixed(2)}%</dd>
            </div>
            <div className="flex justify-between border-b border-[#e5e7eb] pb-1.5">
              <dt className="font-semibold tracking-wide text-[#4b5563] uppercase">Total tax</dt>
              <dd data-testid="total-tax">{money(totals.tax)}</dd>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-lg border-2 border-[#ff5a24] bg-[#fff1eb] px-3 py-2.5">
              <dt className="text-sm font-bold">{status === "paid" ? "Amount paid" : "Balance due"}</dt>
              <dd className="text-lg font-bold text-[#0f172a]" data-testid="balance-due">
                {money(totals.total)}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="h-1.5 bg-[#ff5a24]" aria-hidden="true" />
    </article>
  );
};
