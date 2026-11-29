import { useEffect, useState } from "react";
import { useServices } from "../services.jsx";

// The record for one quipu key: { data, error }. `data` is null while loading and after a failure.
export function useRecord(key) {
  const { api } = useServices();
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    let current = true;
    setState({ data: null, error: null });
    api
      .record(key)
      .then((data) => current && setState({ data, error: null }))
      .catch((error) => current && setState({ data: null, error: error.message }));
    return () => {
      current = false;
    };
  }, [api, key]);
  return state;
}
