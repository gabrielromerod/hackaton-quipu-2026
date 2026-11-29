const KIND = {
  solid: "Solid",
  twisted: "Twisted",
  mottled: "Mottled",
  change: "Color change",
  unresolved: "Unresolved",
};
const hexOr = (hex) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#808080");

function Interval({ interval }) {
  const mode = interval.text.includes(":") && interval.text.includes("-") ? "other" : interval.mode;
  const range = interval.range_cm ? ` · ${interval.range_cm[0]}–${interval.range_cm[1]} cm` : "";
  const source = interval.component_expression ? ` · source components ${interval.component_expression}` : "";
  return (
    <div className="color-interval">
      <strong>{KIND[mode] || "Unresolved"}</strong>
      {range}
      {source}
      <br />
      {interval.components.map((c, i) => (
        <span className="color-component" key={i}>
          <span className="swatch" style={{ background: hexOr(c.hex) }} />
          {c.code}
          {c.description ? ` · ${c.description}` : ""}{" "}
        </span>
      ))}
    </div>
  );
}

// The recorded colour of a cord: its code, and each interval with the swatches it is made of.
export default function ColorDetails({ cord }) {
  if (!cord.color) return "Not recorded";
  const unlocated = cord.color_bands?.some((band) => band.mode === "unlocated");
  return (
    <>
      <code>{cord.color}</code>
      {cord.color_status === "partial" ? " · partial" : ""}
      {(cord.color_intervals || []).map((interval, i) => (
        <Interval key={i} interval={interval} />
      ))}
      {unlocated && <p className="foot">Gray sections have no reliable color range.</p>}
    </>
  );
}
