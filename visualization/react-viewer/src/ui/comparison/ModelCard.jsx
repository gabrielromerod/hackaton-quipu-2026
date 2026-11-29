import Preview from "../common/Preview.jsx";

// One side of a comparison: the group's model in a tall frame, with the whole quipu it belongs to as a miniature in the
// corner (its group shaded). `side`: { swatch, title, detail, model: {url, label}, whole: {url, label, group, groupLabel} }.
export default function ModelCard({ side, dark, children }) {
  const { swatch, title, detail, model, whole } = side;
  return (
    <article className="hv-card">
      <header>
        <h2>
          <i className={`key ${swatch}`} aria-hidden="true" />
          {title}
        </h2>
        <span>{detail}</span>
      </header>
      <div className="hv-frame">
        {model && (
          <Preview
            url={model.url}
            label={model.label}
            dark={dark}
            group={model.group ?? null}
            shade={Boolean(model.shade)}
            fade={model.fade}
            groupLabel={model.groupLabel}
          />
        )}
        {whole && (
          <Preview
            url={whole.url}
            label={`${whole.label} (whole quipu)`}
            dark={dark}
            group={whole.group}
            groupLabel={whole.groupLabel}
            shade
            className="hv-inset"
          />
        )}
      </div>
      {children}
    </article>
  );
}
