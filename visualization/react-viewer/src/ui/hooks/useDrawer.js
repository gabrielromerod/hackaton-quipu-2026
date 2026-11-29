import { useCallback, useState } from "react";

// The data drawer on the right: open or closed, and which tab (record, similar, cords, sets) it shows.
export function useDrawer() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("record");
  const show = useCallback((name) => {
    setTab(name);
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    setTab("record");
  }, []);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  return { open, tab, setTab, show, close, toggle };
}
