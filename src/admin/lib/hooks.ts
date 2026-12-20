import { useEffect, useState, useSyncExternalStore } from "react";

// ---- Hash router: the admin is one static page, so #/invoices/123 needs no server rewrites.
const subscribe = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};
const getRoute = () => window.location.hash.replace(/^#/, "") || "/";
export const useRoute = () => useSyncExternalStore(subscribe, getRoute);
export const go = (route: string) => {
  window.location.hash = route;
};

// ---- Data loading with a reload handle.
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((prev) => ({ ...prev, loading: true }));
    load().then(
      (data) => live && setState({ data, loading: false }),
      (error: Error) => live && setState({ error: error.message, loading: false }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}
