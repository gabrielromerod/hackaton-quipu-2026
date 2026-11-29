import { useEffect, useState } from "react";
import { parseRoute } from "../../domain/routes.js";

// The current address as { key, group, page }; re-read when the hash changes.
export function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
