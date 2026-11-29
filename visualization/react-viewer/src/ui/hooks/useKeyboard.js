import { useEffect, useRef } from "react";
import { commandFor } from "../../domain/keymap.js";

// Turn key presses into commands (domain/keymap.js) and hand them to `run`. Ignored while typing in a field, with a
// modifier held, or while `disabled`. The listener is added once and always reads the latest state.
export function useKeyboard({ disabled, state, run }) {
  const latest = useRef({ disabled, state, run });
  latest.current = { disabled, state, run };
  useEffect(() => {
    const onKey = (e) => {
      const { disabled: off, state: current, run: execute } = latest.current;
      if (off || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const command = commandFor(e.key, current);
      if (!command) return;
      e.preventDefault();
      execute(command);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
}
