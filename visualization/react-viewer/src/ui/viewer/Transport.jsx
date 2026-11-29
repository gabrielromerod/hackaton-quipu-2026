const SPEEDS = [0.5, 1, 2, 4];

function Glyph({ d }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const GLYPHS = {
  start: "M6 5h2v14H6zM20 5v14L9 12z",
  back: "M17 5v14L6 12z",
  play: "M7 5v14l11-7z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  next: "M7 5v14l11-7zM17 5h2v14h-2z",
  end: "M3 5v14l8-7zM11 5v14l8-7zM19 5h2v14h-2z",
};

// The drawing sequence: start over, previous / next cord, play or pause, show all, a scrubber, the speed.
export default function Transport({ scene, state, speed, setSpeed }) {
  const { drawn, playing, count } = state;
  const button = (key, label, onClick, { disabled = false, primary = false, title = label } = {}) => (
    <button
      type="button"
      className={`btn icon-only${primary ? " primary" : ""}`}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      <Glyph d={GLYPHS[key]} />
    </button>
  );
  return (
    <div className="hud-transport transport" role="group" aria-label="Drawing sequence">
      <div className="seg buttons">
        {button("start", "Start over", () => scene?.reset(), { disabled: drawn <= 0 })}
        {button("back", "Previous cord", () => scene?.stepBack(), { disabled: drawn <= 0 })}
        {button(
          playing ? "pause" : "play",
          playing ? "Pause" : "Play",
          () => (playing ? scene?.pause() : scene?.play()),
          { primary: true, title: "Play or pause (Space)" },
        )}
        {button("next", "Next cord", () => scene?.stepForward(), { disabled: drawn >= count })}
        {button("end", "Show all", () => scene?.showAll(), { disabled: drawn >= count, title: "Show all (End)" })}
      </div>
      <input
        type="range"
        min="0"
        max={Math.max(count, 1)}
        step="1"
        value={drawn}
        onChange={(e) => scene?.seek(+e.target.value)}
        aria-label="Cords drawn"
      />
      <span className="count" aria-hidden="true">
        {drawn} / {count}
      </span>
      <label className="field select-field compact">
        <span className="sr-only">Speed</span>
        <select value={speed} onChange={(e) => setSpeed(+e.target.value)} aria-label="Drawing speed">
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
