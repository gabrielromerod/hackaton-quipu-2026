import { useEffect, useMemo, useState } from "react";
import { pageKey } from "../../domain/routes.js";
import { useServices } from "../services.jsx";

export const catalogLabel = (c) =>
  `${c.quipu_id} / ${c.okr_id}${c.alias ? ` · ${c.alias}` : ""}${c.provenance ? ` · ${c.provenance}` : ""}`;

// Every openable quipu, a search over them, and the one currently open. A failed load leaves an empty catalog:
// the page still works for the record in the address bar.
export function useCatalog(activeKey) {
  const { api } = useServices();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  useEffect(() => {
    api
      .catalog()
      .then(setItems)
      .catch(() => setItems([]));
  }, [api]);
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (q ? items.filter((c) => catalogLabel(c).toLowerCase().includes(q)) : items).slice(0, 300);
  }, [items, search]);
  const active = items.find((c) => pageKey(c.href) === activeKey);
  return { matches, search, setSearch, active };
}
