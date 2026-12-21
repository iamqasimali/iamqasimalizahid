import { useEffect, useState, type FormEvent } from "react";
import { getProfile, saveProfile } from "../lib/api";
import { CURRENCIES, type BusinessProfile, type Currency } from "../lib/invoice";
import { Button, ErrorNote, Field, inputClass, Loading, PageTitle, Panel } from "../ui";

export const Settings = () => {
  const [form, setForm] = useState<BusinessProfile>();
  const [taxText, setTaxText] = useState("");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getProfile().then(
      (profile) => {
        setForm(profile);
        setTaxText(String(profile.default_tax_rate));
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  if (!form) return error ? <ErrorNote message={error} /> : <Loading />;
  const set = (key: keyof BusinessProfile) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm({ ...form, [key]: e.target.value });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const taxRate = Number(taxText || 0);
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return setError("Tax must be between 0 and 100 percent.");
    setBusy(true);
    setError(undefined);
    try {
      await saveProfile({
        ...form,
        default_tax_rate: Math.round(taxRate * 100) / 100,
        invoice_prefix: form.invoice_prefix.trim().toUpperCase(),
      });
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <PageTitle title="Your details" />
      <ErrorNote message={error} />
      <p className="mb-4 text-sm text-muted">These print at the top and bottom of every invoice.</p>
      <Panel className="grid gap-4 md:grid-cols-2">
        <Field label="Business or your name">
          <input className={inputClass} value={form.business_name} onChange={set("business_name")} />
        </Field>
        <Field label="Email on invoices">
          <input className={inputClass} type="email" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="Phone">
          <input className={inputClass} value={form.phone} onChange={set("phone")} />
        </Field>
        <Field label="Address">
          <textarea className={inputClass} rows={3} value={form.address} onChange={set("address")} />
        </Field>
        <Field label="How to pay" hint="For example your Payoneer, Wise or bank details. Printed on every invoice.">
          <textarea className={inputClass} rows={4} value={form.payment_details} onChange={set("payment_details")} />
        </Field>
        <div className="grid gap-4">
          <Field
            label="Invoice number prefix"
            hint="With a prefix, numbers look like INV-2026-001. Leave it empty for plain numbers that carry on from your last one, like 000137."
          >
            <input className={inputClass} value={form.invoice_prefix} onChange={set("invoice_prefix")} />
          </Field>
          <Field label="Default currency">
            <select
              className={inputClass}
              value={form.default_currency}
              onChange={(e) => setForm({ ...form, default_currency: e.target.value as Currency })}
            >
              {CURRENCIES.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </select>
          </Field>
          <Field label="Default tax %">
            <input
              className={inputClass}
              inputMode="decimal"
              value={taxText}
              onChange={(e) => {
                setSaved(false);
                setTaxText(e.target.value);
              }}
            />
          </Field>
        </div>
      </Panel>
      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save details"}
        </Button>
        {saved && <span className="text-sm text-emerald-700">Saved.</span>}
      </div>
    </form>
  );
};
