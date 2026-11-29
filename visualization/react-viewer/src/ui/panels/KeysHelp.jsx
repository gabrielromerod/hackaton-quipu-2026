import { KEYS } from "../../domain/keymap.js";

export default function KeysHelp() {
  return (
    <details className="keys">
      <summary>Keyboard</summary>
      <dl>
        {KEYS.map(([keys, what]) => (
          <div key={keys}>
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
