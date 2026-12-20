import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { isAllowed } from "./lib/api";
import { supabase } from "./lib/supabase";
import { Dashboard } from "./pages/Dashboard";
import { CustomerDetail, CustomerEdit, CustomerList, CustomerNew } from "./pages/Customers";
import { InvoiceEdit, InvoiceList, InvoiceNew, InvoiceView } from "./pages/Invoices";
import { Login } from "./pages/Login";
import { Settings } from "./pages/Settings";
import { Loading } from "./ui";
import { useRoute } from "./lib/hooks";

// Sign out after this long with no clicks or typing, in case a laptop is left open.
const IDLE_LIMIT_MS = 30 * 60 * 1000;

const NotConfigured = () => (
  <div className="mx-auto max-w-lg px-6 py-24 text-center">
    <h1 className="text-xl font-semibold">Invoicing isn't set up yet</h1>
    <p className="mt-3 text-sm text-muted">
      Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the site's environment variables and deploy again. DEPLOY.md in
      the repository has the steps.
    </p>
  </div>
);

const Page = ({ route }: { route: string }) => {
  const [path, query = ""] = route.split("?");
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(query);

  if (parts.length === 0) return <Dashboard />;
  if (parts[0] === "customers") {
    if (parts.length === 1) return <CustomerList />;
    if (parts[1] === "new") return <CustomerNew />;
    if (parts[2] === "edit") return <CustomerEdit id={parts[1]} />;
    return <CustomerDetail id={parts[1]} />;
  }
  if (parts[0] === "invoices") {
    if (parts.length === 1) return <InvoiceList />;
    if (parts[1] === "new") return <InvoiceNew customerId={params.get("customer") ?? undefined} />;
    if (parts[2] === "edit") return <InvoiceEdit id={parts[1]} />;
    return <InvoiceView id={parts[1]} />;
  }
  if (parts[0] === "settings") return <Settings />;
  return <p className="text-sm text-muted">That page doesn't exist.</p>;
};

const nav = [
  ["#/", "Dashboard"],
  ["#/invoices", "Invoices"],
  ["#/customers", "Customers"],
  ["#/settings", "Your details"],
] as const;

export const AdminApp = () => {
  const route = useRoute();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [access, setAccess] = useState<{ userId: string; ok: boolean }>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  // Signed in is not enough: the account must also be on the allow-list in the database.
  useEffect(() => {
    if (!session) return;
    const userId = session.user.id;
    isAllowed().then(
      (ok) => {
        setAccess({ userId, ok });
        if (!ok) {
          setNotice("This account doesn't have access.");
          supabase?.auth.signOut();
        }
      },
      () => setAccess({ userId, ok: false }),
    );
  }, [session]);
  const allowed = session && access?.userId === session.user.id ? access.ok : undefined;

  useEffect(() => {
    if (!session) return;
    const signOutIdle = () => {
      setNotice("You were signed out after 30 minutes without activity.");
      supabase?.auth.signOut();
    };
    let timer = window.setTimeout(signOutIdle, IDLE_LIMIT_MS);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(signOutIdle, IDLE_LIMIT_MS);
    };
    const events = ["pointerdown", "keydown"] as const;
    events.forEach((name) => window.addEventListener(name, reset));
    return () => {
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, reset));
    };
  }, [session]);

  if (!supabase) return <NotConfigured />;
  if (session === undefined) return <Loading />;
  if (!session) return <Login notice={notice} />;
  if (allowed !== true) return <Loading />;

  const section = "#/" + (route.split("/").filter(Boolean)[0] ?? "");

  return (
    <div className="min-h-screen bg-sand print:bg-white">
      <header className="border-b border-line bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
          <a href="#/" className="font-semibold">
            Invoicing
          </a>
          <nav className="flex flex-wrap gap-1 text-sm" aria-label="Admin">
            {nav.map(([href, label]) => {
              const active = href === "#/" ? section === "#/" : section === href;
              return (
                <a
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-3 py-1.5 ${active ? "bg-ink text-white" : "text-muted hover:bg-sand hover:text-ink"}`}
                >
                  {label}
                </a>
              );
            })}
          </nav>
          <button
            className="ml-auto text-sm text-muted hover:text-ink"
            onClick={() => {
              setNotice(undefined);
              supabase?.auth.signOut();
            }}
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8 print:max-w-none print:p-0">
        <Page route={route} />
      </main>
    </div>
  );
};
