import Icon from "../common/Icon.jsx";

const MODES = [
  ["recorded", "Recorded colors"],
  ["vivid", "Vivid colors"],
  ["inferred", "Inferred data"],
  ["sets", "Similarity sets"],
];

function ToggleButton({ icon, label, title, pressed, disabled, onClick }) {
  return (
    <button type="button" className="btn" aria-pressed={pressed} disabled={disabled} onClick={onClick} title={title}>
      <Icon name={icon} />
      {label}
    </button>
  );
}

function CommandButton({ icon, label, title, onClick }) {
  return (
    <button type="button" className="btn" onClick={onClick} title={title}>
      <Icon name={icon} />
      {label}
    </button>
  );
}

// How the quipu is coloured and shown (left segment), and where the camera looks (right segment).
export default function Toolbar({ scene, view, canLabel }) {
  const { mode, setMode, dim, setDim, labels, setLabels } = view;
  return (
    <div className="hud-bar" role="toolbar" aria-label="View">
      <div className="seg">
        <label className="field select-field">
          <Icon name="palette" />
          <span className="sr-only">Color</span>
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Color mode">
            {MODES.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <ToggleButton
          icon="focus"
          label="Focus"
          title="Fade cords outside the selection"
          pressed={dim}
          onClick={() => setDim((d) => !d)}
        />
        <ToggleButton
          icon="tag"
          label="Labels"
          title="Cord order and value tags (L)"
          pressed={labels}
          disabled={!canLabel}
          onClick={() => setLabels((v) => !v)}
        />
      </div>
      <div className="seg">
        <CommandButton icon="fit" label="Fit all" title="Show the whole quipu" onClick={() => scene?.fit()} />
        <CommandButton icon="front" label="Front" title="Look straight at it" onClick={() => scene?.front()} />
        <CommandButton icon="cube" label="3/4" title="Three-quarter view" onClick={() => scene?.oblique()} />
        <CommandButton
          icon="wave"
          label="Wave"
          title="Send a ripple along the hanging cords"
          onClick={() => scene?.wave()}
        />
      </div>
    </div>
  );
}
