import { groupColor } from "../../domain/palette.js";

// Previous / next (and optionally play) over a list of matches, with the position.
export function CarouselControls({ index, count, onPrev, onNext, playing, onTogglePlay }) {
  const solo = count < 2;
  return (
    <div className="cmp-nav">
      <button type="button" aria-label="Previous match" onClick={onPrev} disabled={solo}>
        ‹
      </button>
      {onTogglePlay && (
        <button
          type="button"
          aria-pressed={playing}
          aria-label="Play the matches in turn"
          onClick={onTogglePlay}
          disabled={solo}
        >
          {playing ? "❚❚" : "▶"}
        </button>
      )}
      <button type="button" aria-label="Next match" onClick={onNext} disabled={solo}>
        ›
      </button>
      <span>{count ? `${index + 1} / ${count}` : "0 / 0"}</span>
    </div>
  );
}

// The closest matches as a strip of buttons; `name` and `distance` come from the analysis.
export function Ranking({ matches, index, onPick }) {
  if (matches.length < 2) return null;
  return (
    <ol className="hv-ranks" aria-label="Closest groups">
      {matches.slice(0, 40).map((m, i) => (
        <li key={m.name}>
          <button type="button" aria-pressed={i === index} onClick={() => onPick(i)}>
            {m.name}
            <small>{m.distance.toFixed(3)}</small>
          </button>
        </li>
      ))}
    </ol>
  );
}

// Reference groups as pills: choosing one changes what is compared.
export function GroupPicker({ names, sizes, selected, onSelect, label }) {
  return (
    <div className="hv-groups" role="toolbar" aria-label={label}>
      <span className="hud-label">{label}</span>
      {names.map((name, i) => (
        <button
          key={name}
          type="button"
          className="group-pill"
          aria-pressed={selected === name}
          style={{ "--group-color": groupColor(i + 1) }}
          onClick={() => onSelect(name)}
        >
          <i aria-hidden="true" />
          {name} <small>{sizes[name]}p</small>
        </button>
      ))}
    </div>
  );
}
