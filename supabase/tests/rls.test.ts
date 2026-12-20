// Runs the real migration in an in-memory Postgres (PGlite) with a small stand-in
// for Supabase's auth schema and roles, then checks that only the allowed owner
// can read or write anything.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const OWNER = "11111111-1111-1111-1111-111111111111";
const STRANGER = "22222222-2222-2222-2222-222222222222";

const supabaseStub = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated;
  insert into auth.users values ('${OWNER}', 'owner@example.com'), ('${STRANGER}', 'stranger@example.com');
`;

let db: PGlite;

// Run SQL as a given Supabase role and user, the way PostgREST does.
const as = async <T = Record<string, unknown>>(role: "anon" | "authenticated", userId: string | null, sql: string) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId ?? ""}', false); set role ${role};`);
  try {
    const result = await db.query<T>(sql);
    return result.rows;
  } finally {
    await db.exec("reset role;");
  }
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(supabaseStub);
  await db.exec(readFileSync(join(__dirname, "../migrations/0001_invoicing.sql"), "utf8"));
  // Running it twice must be safe (it is meant to be re-runnable).
  await db.exec(readFileSync(join(__dirname, "../migrations/0001_invoicing.sql"), "utf8"));
  await db.exec(`insert into public.allowed_users (user_id) values ('${OWNER}');`);
});

describe("row-level security", () => {
  it("lets the allowed owner create and read customers, invoices and items", async () => {
    await as("authenticated", OWNER, `insert into public.customers (name, email) values ('Acme Ltd', 'billing@acme.test')`);
    const [customer] = await as<{ id: string }>("authenticated", OWNER, `select id from public.customers`);
    expect(customer).toBeDefined();
    await as(
      "authenticated",
      OWNER,
      `insert into public.invoices (customer_id, number, currency) values ('${customer.id}', 'INV-2026-001', 'PKR')`,
    );
    const [invoice] = await as<{ id: string }>("authenticated", OWNER, `select id from public.invoices`);
    await as(
      "authenticated",
      OWNER,
      `insert into public.invoice_items (invoice_id, description, quantity, unit_price_minor) values ('${invoice.id}', 'Website build', 1, 15000000)`,
    );
    const items = await as("authenticated", OWNER, `select * from public.invoice_items`);
    expect(items).toHaveLength(1);
  });

  it("shows nothing to anonymous visitors and refuses their writes", async () => {
    await expect(as("anon", null, `select * from public.customers`)).rejects.toThrow(/permission denied/);
    await expect(as("anon", null, `insert into public.customers (name) values ('x')`)).rejects.toThrow(/permission denied/);
    await expect(as("anon", null, `select public.is_allowed()`)).rejects.toThrow(/permission denied/);
  });

  it("shows nothing to a signed-in user who is not on the allow-list", async () => {
    expect(await as("authenticated", STRANGER, `select * from public.customers`)).toHaveLength(0);
    expect(await as("authenticated", STRANGER, `select * from public.invoices`)).toHaveLength(0);
    expect(await as("authenticated", STRANGER, `select * from public.invoice_items`)).toHaveLength(0);
    const [{ is_allowed }] = await as<{ is_allowed: boolean }>("authenticated", STRANGER, `select public.is_allowed()`);
    expect(is_allowed).toBe(false);
  });

  it("refuses writes from a signed-in user who is not on the allow-list", async () => {
    await expect(
      as("authenticated", STRANGER, `insert into public.customers (name) values ('Sneaky')`),
    ).rejects.toThrow(/row-level security/);
    const changed = await as("authenticated", STRANGER, `update public.customers set name = 'Hacked' returning id`);
    expect(changed).toHaveLength(0);
    const removed = await as("authenticated", STRANGER, `delete from public.invoices returning id`);
    expect(removed).toHaveLength(0);
    const [{ name }] = await as<{ name: string }>("authenticated", OWNER, `select name from public.customers`);
    expect(name).toBe("Acme Ltd");
  });

  it("stops a user from adding themselves to the allow-list", async () => {
    await expect(
      as("authenticated", STRANGER, `insert into public.allowed_users (user_id) values ('${STRANGER}')`),
    ).rejects.toThrow(/permission denied/);
  });

  it("stops the owner from writing rows that claim another owner", async () => {
    await expect(
      as("authenticated", OWNER, `insert into public.customers (owner_id, name) values ('${STRANGER}', 'Planted')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("checks amounts, statuses and dates", async () => {
    const [customer] = await as<{ id: string }>("authenticated", OWNER, `select id from public.customers`);
    await expect(
      as("authenticated", OWNER, `insert into public.invoices (customer_id, number, status) values ('${customer.id}', 'X-1', 'overdue')`),
    ).rejects.toThrow(/check constraint/);
    await expect(
      as(
        "authenticated",
        OWNER,
        `insert into public.invoices (customer_id, number, issue_date, due_date) values ('${customer.id}', 'X-2', '2026-12-20', '2026-12-01')`,
      ),
    ).rejects.toThrow(/check constraint/);
    await expect(
      as("authenticated", OWNER, `insert into public.invoices (customer_id, number) values ('${customer.id}', 'INV-2026-001')`),
    ).rejects.toThrow(/duplicate key/);
  });
});
