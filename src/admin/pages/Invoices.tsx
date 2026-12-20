import { useEffect, useState, type FormEvent } from "react";
import {
  deleteInvoice,
  getInvoice,
  getProfile,
  listCustomers,
  listInvoiceNumbers,
  listInvoices,
  saveInvoice,
  setInvoiceStatus,
} from "../lib/api";
import {
  addDays,
  CURRENCIES,
  displayStatus,
  formatMoney,
  invoiceTotals,
  lineTotal,
  minorToInput,
  nextInvoiceNumber,
  toMinor,
  today,
  validateDraft,
  type Currency,
  type DisplayStatus,
  type Invoice,
  type InvoiceDraft,
} from "../lib/invoice";
import { Button, ErrorNote, Field, inputClass, Loading, PageTitle, Panel, StatusBadge } from "../ui";
import { go, useLoad } from "../lib/hooks";

// ---- List -----------------------------------------------------------------
const filters: ("all" | DisplayStatus)[] = ["all", "draft", "sent", "overdue", "paid", "cancelled"];

export const InvoiceList = () => {
  const { data, error, loading } = useLoad(listInvoices, []);
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  if (loading && !data) return <Loading />;
  const now = today();
  const invoices = (data ?? []).filter((invoice) => filter === "all" || displayStatus(invoice, now) === filter);

  return (
    <>
      <PageTitle title="Invoices" actions={<Button onClick={() => go("/invoices/new")}>New invoice</Button>} />
      <ErrorNote message={error} />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {filters.map((name) => (
          <button
            key={name}
            onClick={() => setFilter(name)}
            aria-pressed={filter === name}
            className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${filter === name ? "bg-ink text-white" : "bg-sand text-muted hover:bg-studio"}`}
          >
            {name}
          </button>
        ))}
      </div>
      {invoices.length === 0 ? (
        <p className="text-sm text-muted">{data?.length ? "No invoices with this status." : "No invoices yet."}</p>
      ) : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Number</th>
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-5 py-3 font-medium">Issued</th>
                <th className="px-5 py-3 font-medium">Due</th>
                <th className="px-5 py-3 text-right font-medium">Total</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {invoices.map((invoice) => (
                <tr key={invoice.id} className="cursor-pointer hover:bg-sand" onClick={() => go(`/invoices/${invoice.id}`)}>
                  <td className="px-5 py-3 font-medium">
                    <a href={`#/invoices/${invoice.id}`}>{invoice.number}</a>
                  </td>
                  <td className="px-5 py-3">{invoice.customers?.name}</td>
                  <td className="px-5 py-3">{invoice.issue_date}</td>
                  <td className="px-5 py-3">{invoice.due_date}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    {formatMoney(invoiceTotals(invoice.invoice_items ?? [], invoice.tax_rate).total, invoice.currency)}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={displayStatus(invoice, now)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
};

// ---- Create and edit -------------------------------------------------------
const emptyLine = { description: "", quantity: "1", unit_price: "" };

const draftFrom = (invoice: Invoice): InvoiceDraft => ({
  customer_id: invoice.customer_id,
  number: invoice.number,
  issue_date: invoice.issue_date,
  due_date: invoice.due_date,
  currency: invoice.currency,
  tax_rate: String(invoice.tax_rate),
  notes: invoice.notes,
  items: (invoice.invoice_items ?? []).map((item) => ({
    description: item.description,
    quantity: String(item.quantity),
    unit_price: minorToInput(item.unit_price_minor),
  })),
});

const InvoiceForm = ({ initial, id }: { initial: InvoiceDraft; id?: string }) => {
  const customers = useLoad(listCustomers, []);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof InvoiceDraft>(key: K, value: InvoiceDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setLine = (index: number, key: keyof typeof emptyLine, value: string) =>
    setDraft((d) => ({ ...d, items: d.items.map((line, i) => (i === index ? { ...line, [key]: value } : line)) }));

  const preview = draft.items.map((line) => ({
    quantity: Number(line.quantity) > 0 ? Number(line.quantity) : 0,
    unit_price_minor: toMinor(line.unit_price) ?? 0,
  }));
  const totals = invoiceTotals(preview, Number(draft.tax_rate) || 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { errors: problems, value } = validateDraft(draft);
    setErrors(problems);
    if (problems.length) return;
    setBusy(true);
    try {
      const savedId = await saveInvoice(value, id);
      go(`/invoices/${savedId}`);
    } catch (e) {
      setErrors([(e as Error).message]);
    } finally {
      setBusy(false);
    }
  };

  const noCustomers = !customers.loading && (customers.data ?? []).length === 0;

  return (
    <form onSubmit={submit}>
      <ErrorNote message={errors.length ? errors : customers.error} />
      {noCustomers && (
        <p className="mb-4 rounded-xl bg-sand px-4 py-3 text-sm">
          Add a customer first. <a className="underline" href="#/customers/new">New customer</a>
        </p>
      )}
      <Panel className="grid gap-4 md:grid-cols-3">
        <Field label="Customer">
          <select className={inputClass} value={draft.customer_id} onChange={(e) => set("customer_id", e.target.value)}>
            <option value="">Choose…</option>
            {(customers.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.company ? ` (${c.company})` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Invoice number">
          <input className={inputClass} value={draft.number} onChange={(e) => set("number", e.target.value)} />
        </Field>
        <Field label="Currency">
          <select className={inputClass} value={draft.currency} onChange={(e) => set("currency", e.target.value as Currency)}>
            {CURRENCIES.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </Field>
        <Field label="Issue date">
          <input className={inputClass} type="date" value={draft.issue_date} onChange={(e) => set("issue_date", e.target.value)} />
        </Field>
        <Field label="Due date">
          <input className={inputClass} type="date" value={draft.due_date} onChange={(e) => set("due_date", e.target.value)} />
        </Field>
        <Field label="Tax %">
          <input
            className={inputClass}
            inputMode="decimal"
            value={draft.tax_rate}
            onChange={(e) => set("tax_rate", e.target.value)}
          />
        </Field>
      </Panel>

      <Panel className="mt-4">
        <div className="hidden gap-3 pb-2 text-xs tracking-wide text-muted uppercase md:grid md:grid-cols-[1fr_6rem_9rem_9rem_2.5rem]">
          <span>Description</span>
          <span>Qty</span>
          <span>Unit price</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        <div className="space-y-3">
          {draft.items.map((line, index) => (
            <div key={index} className="grid gap-3 md:grid-cols-[1fr_6rem_9rem_9rem_2.5rem] md:items-center">
              <input
                className={inputClass}
                placeholder="What you did"
                aria-label={`Line ${index + 1} description`}
                value={line.description}
                onChange={(e) => setLine(index, "description", e.target.value)}
              />
              <input
                className={inputClass}
                inputMode="decimal"
                aria-label={`Line ${index + 1} quantity`}
                value={line.quantity}
                onChange={(e) => setLine(index, "quantity", e.target.value)}
              />
              <input
                className={inputClass}
                inputMode="decimal"
                placeholder="0.00"
                aria-label={`Line ${index + 1} unit price`}
                value={line.unit_price}
                onChange={(e) => setLine(index, "unit_price", e.target.value)}
              />
              <span className="text-right text-sm">{formatMoney(lineTotal(preview[index]), draft.currency)}</span>
              <button
                type="button"
                className="rounded-full p-2 text-muted hover:bg-sand hover:text-ink"
                aria-label={`Remove line ${index + 1}`}
                onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <Button type="button" variant="light" className="mt-4" onClick={() => set("items", [...draft.items, { ...emptyLine }])}>
          Add line
        </Button>
        <dl className="mt-6 ml-auto max-w-xs space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd>{formatMoney(totals.subtotal, draft.currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Tax ({Number(draft.tax_rate) || 0}%)</dt>
            <dd>{formatMoney(totals.tax, draft.currency)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
            <dt>Total</dt>
            <dd>{formatMoney(totals.total, draft.currency)}</dd>
          </div>
        </dl>
      </Panel>

      <Panel className="mt-4">
        <Field label="Notes on the invoice" hint="Printed on the invoice, for example payment terms or a thank-you.">
          <textarea className={inputClass} rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
      </Panel>

      <div className="mt-4 flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save invoice"}
        </Button>
        <Button type="button" variant="light" onClick={() => go(id ? `/invoices/${id}` : "/invoices")}>
          Cancel
        </Button>
      </div>
    </form>
  );
};

export const InvoiceNew = ({ customerId }: { customerId?: string }) => {
  const [initial, setInitial] = useState<InvoiceDraft>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    Promise.all([getProfile(), listInvoiceNumbers()]).then(
      ([profile, numbers]) => {
        const issue = today();
        setInitial({
          customer_id: customerId ?? "",
          number: nextInvoiceNumber(numbers, profile.invoice_prefix, Number(issue.slice(0, 4))),
          issue_date: issue,
          due_date: addDays(issue, 14),
          currency: profile.default_currency,
          tax_rate: String(profile.default_tax_rate),
          notes: "",
          items: [{ ...emptyLine }],
        });
      },
      (e: Error) => setError(e.message),
    );
  }, [customerId]);

  return (
    <>
      <PageTitle title="New invoice" />
      <ErrorNote message={error} />
      {initial ? <InvoiceForm initial={initial} /> : !error && <Loading />}
    </>
  );
};

export const InvoiceEdit = ({ id }: { id: string }) => {
  const { data, error, loading } = useLoad(() => getInvoice(id), [id]);
  if (loading) return <Loading />;
  if (!data) return <ErrorNote message={error ?? "That invoice wasn't found."} />;
  return (
    <>
      <PageTitle title={`Edit ${data.number}`} />
      <InvoiceForm initial={draftFrom(data)} id={id} />
    </>
  );
};

// ---- View, print and PDF ---------------------------------------------------
export const InvoiceView = ({ id }: { id: string }) => {
  const invoice = useLoad(() => getInvoice(id), [id]);
  const profile = useLoad(getProfile, []);
  const customers = useLoad(listCustomers, []);
  const [error, setError] = useState<string>();

  const inv = invoice.data;
  useEffect(() => {
    // The browser's "Save as PDF" uses the page title as the file name.
    if (inv) document.title = `${inv.number} – ${inv.customers?.name ?? "Invoice"}`;
    return () => {
      document.title = "Invoicing";
    };
  }, [inv]);

  if (invoice.loading || profile.loading || customers.loading) return <Loading />;
  if (!inv) return <ErrorNote message={invoice.error ?? "That invoice wasn't found."} />;
  const me = profile.data;
  const customer = (customers.data ?? []).find((c) => c.id === inv.customer_id);
  const items = inv.invoice_items ?? [];
  const totals = invoiceTotals(items, inv.tax_rate);
  const status = displayStatus(inv);

  const changeStatus = async (next: Invoice["status"]) => {
    try {
      await setInvoiceStatus(inv.id, next, next === "paid" ? today() : null);
      invoice.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete invoice ${inv.number}? This can't be undone.`)) return;
    try {
      await deleteInvoice(inv.id);
      go("/invoices");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <>
      <PageTitle
        title={inv.number}
        actions={
          <>
            <Button variant="light" onClick={() => go(`/invoices/${inv.id}/edit`)}>
              Edit
            </Button>
            {inv.status === "draft" && (
              <Button variant="light" onClick={() => changeStatus("sent")} title="Marks it as sent. Nothing is emailed.">
                Mark as sent
              </Button>
            )}
            {(inv.status === "sent" || inv.status === "draft") && (
              <Button variant="light" onClick={() => changeStatus("paid")}>
                Mark as paid
              </Button>
            )}
            {inv.status === "paid" && (
              <Button variant="light" onClick={() => changeStatus("sent")}>
                Mark as unpaid
              </Button>
            )}
            {inv.status !== "cancelled" && inv.status !== "paid" && (
              <Button variant="light" onClick={() => changeStatus("cancelled")}>
                Cancel invoice
              </Button>
            )}
            <Button onClick={() => window.print()}>Print or save PDF</Button>
          </>
        }
      />
      <ErrorNote message={error ?? profile.error ?? customers.error} />
      <p className="mb-4 flex items-center gap-2 text-sm text-muted print:hidden">
        Status: <StatusBadge status={status} />
        {inv.paid_on && <span>paid on {inv.paid_on}</span>}
      </p>

      <article className="invoice-sheet rounded-card border border-line bg-white p-8 text-sm md:p-12 print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap justify-between gap-6">
          <div>
            <p className="text-2xl font-semibold">{me?.business_name || "Your business name"}</p>
            <p className="mt-2 whitespace-pre-line text-muted">
              {[me?.address, me?.email, me?.phone].filter(Boolean).join("\n")}
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-semibold tracking-tight">INVOICE</p>
            <p className="mt-2 font-medium">{inv.number}</p>
            <p className="text-muted">Issued {inv.issue_date}</p>
            <p className="text-muted">Due {inv.due_date}</p>
            {status === "paid" && <p className="mt-1 font-semibold text-emerald-700">PAID</p>}
          </div>
        </header>

        <section className="mt-10">
          <p className="text-xs tracking-wide text-muted uppercase">Bill to</p>
          <p className="mt-1 font-medium">{customer?.name ?? inv.customers?.name}</p>
          {customer && (
            <p className="whitespace-pre-line text-muted">
              {[customer.company, customer.address, customer.email, customer.phone].filter(Boolean).join("\n")}
            </p>
          )}
        </section>

        <table className="mt-10 w-full text-left">
          <thead className="border-b border-ink text-xs tracking-wide uppercase">
            <tr>
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Qty</th>
              <th className="py-2 text-right font-medium">Unit price</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((item) => (
              <tr key={item.id ?? item.position}>
                <td className="py-3 pr-4 whitespace-pre-line">{item.description}</td>
                <td className="py-3 text-right">{item.quantity}</td>
                <td className="py-3 text-right whitespace-nowrap">{formatMoney(item.unit_price_minor, inv.currency)}</td>
                <td className="py-3 text-right whitespace-nowrap">{formatMoney(lineTotal(item), inv.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-6 ml-auto max-w-xs space-y-1">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd>{formatMoney(totals.subtotal, inv.currency)}</dd>
          </div>
          {inv.tax_rate > 0 && (
            <div className="flex justify-between">
              <dt className="text-muted">Tax ({inv.tax_rate}%)</dt>
              <dd>{formatMoney(totals.tax, inv.currency)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-ink pt-2 text-base font-semibold">
            <dt>Total due</dt>
            <dd>{formatMoney(totals.total, inv.currency)}</dd>
          </div>
        </dl>

        {(inv.notes || me?.payment_details) && (
          <footer className="mt-12 grid gap-6 border-t border-line pt-6 md:grid-cols-2 print:grid-cols-2">
            {me?.payment_details && (
              <div>
                <p className="text-xs tracking-wide text-muted uppercase">How to pay</p>
                <p className="mt-1 whitespace-pre-line">{me.payment_details}</p>
              </div>
            )}
            {inv.notes && (
              <div>
                <p className="text-xs tracking-wide text-muted uppercase">Notes</p>
                <p className="mt-1 whitespace-pre-line">{inv.notes}</p>
              </div>
            )}
          </footer>
        )}
      </article>

      <div className="mt-6 print:hidden">
        <Button variant="danger" onClick={remove}>
          Delete invoice
        </Button>
      </div>
    </>
  );
};
