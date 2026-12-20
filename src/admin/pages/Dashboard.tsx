import { listInvoices } from "../lib/api";
import {
  displayStatus,
  formatMoney,
  invoiceTotals,
  summarize,
  today,
  type Currency,
  type TotalsByCurrency,
} from "../lib/invoice";
import { Button, ErrorNote, Loading, PageTitle, Panel, StatusBadge } from "../ui";
import { go, useLoad } from "../lib/hooks";

const Amounts = ({ totals }: { totals: TotalsByCurrency }) => {
  const entries = Object.entries(totals) as [Currency, number][];
  if (entries.length === 0) return <p className="text-2xl font-semibold text-subtle">0</p>;
  return (
    <div className="space-y-1">
      {entries.map(([currency, amount]) => (
        <p key={currency} className="text-2xl font-semibold">
          {formatMoney(amount, currency)}
        </p>
      ))}
    </div>
  );
};

export const Dashboard = () => {
  const { data, error, loading } = useLoad(listInvoices, []);
  if (loading && !data) return <Loading />;
  const invoices = data ?? [];
  const summary = summarize(invoices);
  const now = today();
  const overdue = invoices.filter((invoice) => displayStatus(invoice, now) === "overdue");

  return (
    <>
      <PageTitle
        title="Dashboard"
        actions={
          <>
            <Button variant="light" onClick={() => go("/customers/new")}>
              New customer
            </Button>
            <Button onClick={() => go("/invoices/new")}>New invoice</Button>
          </>
        }
      />
      <ErrorNote message={error} />
      <div className="grid gap-4 md:grid-cols-3">
        <Panel>
          <p className="mb-2 text-xs tracking-wide text-muted uppercase">Waiting to be paid</p>
          <Amounts totals={summary.outstanding} />
          <p className="mt-2 text-xs text-muted">{summary.counts.sent + summary.counts.overdue} sent invoices</p>
        </Panel>
        <Panel className={overdue.length ? "border-red-200" : ""}>
          <p className="mb-2 text-xs tracking-wide text-muted uppercase">Overdue</p>
          <Amounts totals={summary.overdue} />
          <p className="mt-2 text-xs text-muted">{summary.counts.overdue} past their due date</p>
        </Panel>
        <Panel>
          <p className="mb-2 text-xs tracking-wide text-muted uppercase">Paid this month</p>
          <Amounts totals={summary.paidThisMonth} />
          <p className="mt-2 text-xs text-muted">{summary.counts.draft} drafts not sent yet</p>
        </Panel>
      </div>

      <h2 className="mt-10 mb-3 text-lg font-semibold">Overdue invoices</h2>
      {overdue.length === 0 ? (
        <p className="text-sm text-muted">Nothing is overdue.</p>
      ) : (
        <Panel className="p-0">
          <ul className="divide-y divide-line">
            {overdue.map((invoice) => (
              <li key={invoice.id}>
                <a href={`#/invoices/${invoice.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-sand">
                  <span>
                    <span className="font-medium">{invoice.number}</span>
                    <span className="ml-2 text-sm text-muted">{invoice.customers?.name}</span>
                  </span>
                  <span className="flex items-center gap-3 text-sm">
                    <span className="text-muted">due {invoice.due_date}</span>
                    <span className="font-medium">
                      {formatMoney(invoiceTotals(invoice.invoice_items ?? [], invoice.tax_rate).total, invoice.currency)}
                    </span>
                    <StatusBadge status="overdue" />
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
