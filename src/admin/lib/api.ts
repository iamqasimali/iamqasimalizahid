// Every call goes through the signed-in Supabase session; row-level security decides what comes back.
import { db } from "./supabase";
import { emptyProfile, type BusinessProfile, type Customer, type Invoice, type InvoiceItem, type StoredStatus } from "./invoice";

const fail = (error: { message: string; code?: string } | null, friendly?: Record<string, string>) => {
  if (!error) return;
  throw new Error((error.code && friendly?.[error.code]) || error.message);
};

// ---- Access ---------------------------------------------------------------
export const isAllowed = async () => {
  const { data, error } = await db().rpc("is_allowed");
  fail(error);
  return data === true;
};

// ---- Business profile -----------------------------------------------------
export const getProfile = async (): Promise<BusinessProfile> => {
  const { data, error } = await db().from("business_profile").select("*").maybeSingle();
  fail(error);
  return data ? { ...emptyProfile, ...data, default_tax_rate: Number(data.default_tax_rate) } : emptyProfile;
};

export const saveProfile = async (profile: BusinessProfile) => {
  const { data: session } = await db().auth.getUser();
  const { error } = await db()
    .from("business_profile")
    .upsert({ ...profile, owner_id: session.user?.id }, { onConflict: "owner_id" });
  fail(error);
};

// ---- Customers ------------------------------------------------------------
const customerFields = "id, name, company, email, phone, address, notes, created_at";

export const listCustomers = async (): Promise<Customer[]> => {
  const { data, error } = await db().from("customers").select(customerFields).order("name");
  fail(error);
  return data ?? [];
};

export const getCustomer = async (id: string): Promise<Customer | null> => {
  const { data, error } = await db().from("customers").select(customerFields).eq("id", id).maybeSingle();
  fail(error);
  return data;
};

export const saveCustomer = async (customer: Omit<Customer, "id" | "created_at">, id?: string) => {
  const query = id
    ? db().from("customers").update(customer).eq("id", id).select("id").single()
    : db().from("customers").insert(customer).select("id").single();
  const { data, error } = await query;
  fail(error);
  return data!.id as string;
};

export const deleteCustomer = async (id: string) => {
  const { error } = await db().from("customers").delete().eq("id", id);
  fail(error, { "23503": "This customer still has invoices. Delete or move those first." });
};

// ---- Invoices -------------------------------------------------------------
const invoiceFields =
  "id, customer_id, number, issue_date, due_date, currency, tax_rate, status, paid_on, notes, invoice_items(id, position, description, quantity, unit_price_minor), customers(id, name, company)";

const normalize = (row: Record<string, unknown>): Invoice => {
  const invoice = row as unknown as Invoice;
  return {
    ...invoice,
    tax_rate: Number(invoice.tax_rate),
    invoice_items: (invoice.invoice_items ?? [])
      .map((item) => ({ ...item, quantity: Number(item.quantity), unit_price_minor: Number(item.unit_price_minor) }))
      .sort((a, b) => a.position - b.position),
  };
};

export const listInvoices = async (): Promise<Invoice[]> => {
  const { data, error } = await db().from("invoices").select(invoiceFields).order("issue_date", { ascending: false });
  fail(error);
  return (data ?? []).map(normalize);
};

export const getInvoice = async (id: string): Promise<Invoice | null> => {
  const { data, error } = await db().from("invoices").select(invoiceFields).eq("id", id).maybeSingle();
  fail(error);
  return data ? normalize(data) : null;
};

export const listInvoiceNumbers = async (): Promise<string[]> => {
  const { data, error } = await db().from("invoices").select("number");
  fail(error);
  return (data ?? []).map((row) => row.number as string);
};

type InvoiceInput = Omit<Invoice, "id" | "status" | "paid_on" | "invoice_items" | "customers"> & {
  items: InvoiceItem[];
};

/**
 * Saves the invoice, then its lines. New lines are written before old ones are removed,
 * so a failed save never leaves an invoice with no lines.
 */
export const saveInvoice = async ({ items, ...invoice }: InvoiceInput, id?: string) => {
  const duplicate = { "23505": "Another invoice already uses this number." };
  let invoiceId = id;
  if (invoiceId) {
    const { error } = await db().from("invoices").update(invoice).eq("id", invoiceId);
    fail(error, duplicate);
  } else {
    const { data, error } = await db().from("invoices").insert(invoice).select("id").single();
    fail(error, duplicate);
    invoiceId = data!.id as string;
  }

  const { data: old, error: oldError } = await db().from("invoice_items").select("id").eq("invoice_id", invoiceId);
  fail(oldError);
  const { error: insertError } = await db()
    .from("invoice_items")
    .insert(items.map((item, position) => ({ ...item, id: undefined, position, invoice_id: invoiceId })));
  fail(insertError);
  const oldIds = (old ?? []).map((row) => row.id as string);
  if (oldIds.length) {
    const { error } = await db().from("invoice_items").delete().in("id", oldIds);
    fail(error);
  }
  return invoiceId!;
};

export const setInvoiceStatus = async (id: string, status: StoredStatus, paidOn: string | null) => {
  const { error } = await db()
    .from("invoices")
    .update({ status, paid_on: status === "paid" ? paidOn : null })
    .eq("id", id);
  fail(error);
};

export const deleteInvoice = async (id: string) => {
  const { error } = await db().from("invoices").delete().eq("id", id);
  fail(error);
};
