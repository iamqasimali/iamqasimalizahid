import { useState, type FormEvent } from "react";
import { deleteCustomer, getCustomer, listCustomers, listInvoices, saveCustomer } from "../lib/api";
import { displayStatus, formatMoney, invoiceTotals, type Customer } from "../lib/invoice";
import { Button, ErrorNote, Field, inputClass, Loading, PageTitle, Panel, StatusBadge } from "../ui";
import { go, useLoad } from "../lib/hooks";

export const CustomerList = () => {
  const { data, error, loading } = useLoad(listCustomers, []);
  const [query, setQuery] = useState("");
  if (loading && !data) return <Loading />;
  const needle = query.trim().toLowerCase();
  const customers = (data ?? []).filter((c) =>
    [c.name, c.company, c.email, c.phone].some((value) => value.toLowerCase().includes(needle)),
  );

  return (
    <>
      <PageTitle title="Customers" actions={<Button onClick={() => go("/customers/new")}>New customer</Button>} />
      <ErrorNote message={error} />
      <input
        className={`${inputClass} mb-4 max-w-sm`}
        placeholder="Search name, company, email or phone"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search customers"
      />
      {customers.length === 0 ? (
        <p className="text-sm text-muted">{data?.length ? "No customer matches that search." : "No customers yet."}</p>
      ) : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Company</th>
                <th className="px-5 py-3 font-medium">Email</th>
                <th className="px-5 py-3 font-medium">Phone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {customers.map((customer) => (
                <tr key={customer.id} className="cursor-pointer hover:bg-sand" onClick={() => go(`/customers/${customer.id}`)}>
                  <td className="px-5 py-3 font-medium">
                    <a href={`#/customers/${customer.id}`}>{customer.name}</a>
                  </td>
                  <td className="px-5 py-3">{customer.company}</td>
                  <td className="px-5 py-3">{customer.email}</td>
                  <td className="px-5 py-3">{customer.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
};

const blank: Omit<Customer, "id" | "created_at"> = { name: "", company: "", email: "", phone: "", address: "", notes: "" };

const CustomerForm = ({ initial, id }: { initial: Omit<Customer, "id" | "created_at">; id?: string }) => {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return setError("Add the customer's name.");
    setBusy(true);
    setError(undefined);
    try {
      const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as typeof form;
      const savedId = await saveCustomer(trimmed, id);
      go(`/customers/${savedId}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id || !window.confirm(`Delete ${form.name}? This can't be undone.`)) return;
    try {
      await deleteCustomer(id);
      go("/customers");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <form onSubmit={submit}>
      <ErrorNote message={error} />
      <Panel className="grid gap-4 md:grid-cols-2">
        <Field label="Name">
          <input className={inputClass} required value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Company">
          <input className={inputClass} value={form.company} onChange={set("company")} />
        </Field>
        <Field label="Email">
          <input className={inputClass} type="email" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="Phone">
          <input className={inputClass} type="tel" value={form.phone} onChange={set("phone")} />
        </Field>
        <Field label="Address">
          <textarea className={inputClass} rows={3} value={form.address} onChange={set("address")} />
        </Field>
        <Field label="Private notes" hint="Only you see these. They never print on an invoice.">
          <textarea className={inputClass} rows={3} value={form.notes} onChange={set("notes")} />
        </Field>
      </Panel>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save customer"}
        </Button>
        <Button type="button" variant="light" onClick={() => go(id ? `/customers/${id}` : "/customers")}>
          Cancel
        </Button>
        {id && (
          <Button type="button" variant="danger" onClick={remove} className="ml-auto">
            Delete customer
          </Button>
        )}
      </div>
    </form>
  );
};

export const CustomerNew = () => (
  <>
    <PageTitle title="New customer" />
    <CustomerForm initial={blank} />
  </>
);

export const CustomerEdit = ({ id }: { id: string }) => {
  const { data, error, loading } = useLoad(() => getCustomer(id), [id]);
  if (loading) return <Loading />;
  if (!data) return <ErrorNote message={error ?? "That customer wasn't found."} />;
  const { id: _id, created_at: _created, ...initial } = data;
  void _id;
  void _created;
  return (
    <>
      <PageTitle title={`Edit ${data.name}`} />
      <CustomerForm initial={initial} id={id} />
    </>
  );
};

export const CustomerDetail = ({ id }: { id: string }) => {
  const customer = useLoad(() => getCustomer(id), [id]);
  const invoices = useLoad(listInvoices, []);
  if (customer.loading) return <Loading />;
  const c = customer.data;
  if (!c) return <ErrorNote message={customer.error ?? "That customer wasn't found."} />;
  const theirs = (invoices.data ?? []).filter((invoice) => invoice.customer_id === id);

  return (
    <>
      <PageTitle
        title={c.name}
        actions={
          <>
            <Button variant="light" onClick={() => go(`/customers/${id}/edit`)}>
              Edit
            </Button>
            <Button onClick={() => go(`/invoices/new?customer=${id}`)}>New invoice</Button>
          </>
        }
      />
      <ErrorNote message={invoices.error} />
      <Panel className="grid gap-4 text-sm md:grid-cols-2">
        {(
          [
            ["Company", c.company],
            ["Email", c.email],
            ["Phone", c.phone],
            ["Address", c.address],
            ["Private notes", c.notes],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <p className="text-xs tracking-wide text-muted uppercase">{label}</p>
            <p className="mt-1 whitespace-pre-line">{value || "—"}</p>
          </div>
        ))}
      </Panel>
      <h2 className="mt-8 mb-3 text-lg font-semibold">Invoices</h2>
      {theirs.length === 0 ? (
        <p className="text-sm text-muted">No invoices for this customer yet.</p>
      ) : (
        <Panel className="p-0">
          <ul className="divide-y divide-line">
            {theirs.map((invoice) => (
              <li key={invoice.id}>
                <a href={`#/invoices/${invoice.id}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-sand">
                  <span className="font-medium">{invoice.number}</span>
                  <span className="flex items-center gap-3">
                    {formatMoney(invoiceTotals(invoice.invoice_items ?? [], invoice.tax_rate).total, invoice.currency)}
                    <StatusBadge status={displayStatus(invoice)} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
};
