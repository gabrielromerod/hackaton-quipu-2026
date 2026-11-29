import { useEffect, useMemo } from "react";
import { parseHref } from "../../domain/routes.js";
import { scoreChips } from "../../domain/similarity.js";
import Icon from "../common/Icon.jsx";
import ComparisonGrid from "../comparison/ComparisonGrid.jsx";
import { CarouselControls, Ranking } from "../comparison/Controls.jsx";

const pendants = (n) => `${n} ${n === 1 ? "pendant" : "pendants"}`;

// The selected group of the open quipu as the first side.
function hereSide(quipuKey, group, values) {
  const name = `${quipuKey.replace("_", " / ")} · G${group.number}`;
  return {
    swatch: "a",
    title: name,
    name,
    detail: pendants(group.size),
    values,
    model: {
      url: `${quipuKey}_G${group.source_group_id}.glb?view=mesh-v3`,
      label: `Group G${group.number} of this quipu`,
    },
    whole: {
      url: `/${quipuKey}.glb`,
      label: quipuKey,
      group: Number(group.source_group_id),
      groupLabel: `G${group.number}`,
    },
  };
}

// A similar group of another quipu as the second side.
function thereSide(h, onOpen) {
  const target = parseHref(h.href);
  const name = `${h.okr_id || h.quipu_id} · G${h.group_number}`;
  return {
    swatch: "b",
    title: name,
    name,
    detail: `${pendants(h.size)} · ${h.provenance || "provenance not recorded"}`,
    values: h.values ?? [],
    model: { url: h.preview, label: `Matching group ${name}` },
    whole: target && {
      url: `/${target.key}.glb`,
      label: h.okr_id,
      group: Number(target.group),
      groupLabel: `G${h.group_number}`,
    },
    open: target && { target, label: `Open ${h.okr_id} in 3D →`, onOpen },
  };
}

// The selected group against one similar group of another quipu: the same comparison as the Huánuco page, opened over the
// viewer. Scores come from the analysis; nothing is recomputed here.
export default function CompareOverlay({ quipuKey, group, values, neighbors, index, setIndex, dark, onClose }) {
  const count = neighbors.length;
  const step = (delta) => setIndex((index + delta + count) % count);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIndex((index + 1) % count);
      if (e.key === "ArrowLeft") setIndex((index - 1 + count) % count);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [index, count, onClose, setIndex]);
  const ranking = useMemo(
    () => neighbors.map((h) => ({ name: `${h.okr_id || h.quipu_id} · G${h.group_number}`, distance: h.distance ?? 0 })),
    [neighbors],
  );

  const hit = neighbors[index];
  if (!hit) return null;
  return (
    <div className="cmp" role="dialog" aria-label="Compare groups side by side">
      <header className="cmp-top">
        <button type="button" onClick={onClose}>
          <Icon name="back" />
          Back to the quipu
        </button>
        <h2>Compare</h2>
        <CarouselControls index={index} count={count} onPrev={() => step(-1)} onNext={() => step(1)} />
      </header>
      <section className="hv-eq">
        <ComparisonGrid
          a={hereSide(quipuKey, group, values)}
          b={thereSide(hit, onClose)}
          score={{ value: (hit.distance ?? 0).toFixed(3), caption: "distance · lower is closer" }}
          chips={scoreChips(hit)}
          dark={dark}
        />
        <Ranking matches={ranking} index={index} onPick={setIndex} />
      </section>
    </div>
  );
}
