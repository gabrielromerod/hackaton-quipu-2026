import { useEffect, useState } from "react";
import { useServices } from "../services.jsx";

// The Huánuco comparison, loaded once: { data, error }, data = { G1: { values, single, matches: [...] }, ... }.
export function useHuanuco() {
  const { api } = useServices();
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    api
      .huanuco()
      .then((data) => setState({ data, error: null }))
      .catch((error) => setState({ data: null, error: error.message }));
  }, [api]);
  return state;
}

// Step through a ranked list of matches by hand or on a timer.
export function useCarousel(length, resetKey, intervalMs = 3200) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setIndex(0), [resetKey]);
  useEffect(() => {
    if (!playing || length < 2) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % length), intervalMs);
    return () => clearInterval(timer);
  }, [playing, length, intervalMs]);
  const step = (delta) => setIndex((i) => (i + delta + length) % length);
  return {
    index,
    setIndex,
    playing,
    togglePlay: () => setPlaying((p) => !p),
    next: () => step(1),
    prev: () => step(-1),
  };
}
