import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveCriterionHighlight } from "../../domain/criterionHighlight.js";
import {
  computeCategoryLeaders,
  computeCorpusMedians,
  familyPresetWeights,
  filterRanking,
  presetWeights,
  recomputeRanking,
  variableList,
} from "../../domain/huanucoRanking.js";
import { recordHref } from "../../domain/routes.js";
import Preview from "../common/Preview.jsx";
import CategoryLeaders from "./CategoryLeaders.jsx";
import CriterionPanel from "./CriterionPanel.jsx";
import { CordAlignmentTable, ServiceBlocksTable } from "./EvidenceTables.jsx";
import RankingBar from "./RankingBar.jsx";
import VariablesBreakdown from "./VariablesBreakdown.jsx";
import { CorpusDistributionChart, FamilyRadarChart, ServiceBlocksChart } from "./VisualCharts.jsx";

const fmt = (n) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(3) : "—");
const labelOf = (r) => `${r.quipu_id || r.record_key.split(":")[0]} / ${r.okr_id}`;
const scrollStageTop = () => document.querySelector(".hv")?.scrollTo({ top: 0, behavior: "smooth" });

// Gallery-style Huánuco comparison: two tall 3D quipu frames side by side with full-quipu insets,
// interactive criteria that light up both 3D models live, shareable URL, ←/→ navigation, and rich visual sections.
export default function HuanucoRankingView({ data, error, dark, initialKey = null }) {
  const [preset, setPreset] = useState("default");
  const [weights, setWeights] = useState(null);
  const [query, setQuery] = useState("");
  const [onlyEvaluable, setOnlyEvaluable] = useState(true);
  const [onlyStrong, setOnlyStrong] = useState(false);
  const [onlyAccounting, setOnlyAccounting] = useState(false);
  const [onlyWithEvidence, setOnlyWithEvidence] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);
  const [criterion, setCriterion] = useState("s_align");
  const [activeBlock, setActiveBlock] = useState(null);
  const [activePair, setActivePair] = useState(null);
  const [evidenceTab, setEvidenceTab] = useState("align");
  const detailsRef = useRef(null);

  useEffect(() => {
    if (data?.weights && !weights) setWeights({ ...data.weights });
  }, [data, weights]);

  const activeWeights = weights || data?.weights || {};
  const varsMeta = useMemo(() => variableList(data?.variables || {}), [data]);
  const ranked = useMemo(
    () => (data?.records ? recomputeRanking(data.records, activeWeights, data.weights) : []),
    [data, activeWeights],
  );
  const medians = useMemo(() => computeCorpusMedians(ranked), [ranked]);

  useEffect(() => {
    if (!initialKey || !ranked.length) return;
    const hit = ranked.find((r) => r.key === initialKey);
    if (!hit) return;
    if (!hit.gates?.C1_evaluable) setOnlyEvaluable(false);
    setOnlyStrong(false);
    setOnlyAccounting(false);
    setOnlyWithEvidence(false);
    setQuery("");
    setSelectedKey(hit.record_key);
  }, [initialKey, ranked]);

  const filtered = useMemo(
    () => filterRanking(ranked, { query, onlyEvaluable, onlyStrong, onlyAccounting, onlyWithEvidence }),
    [ranked, query, onlyEvaluable, onlyStrong, onlyAccounting, onlyWithEvidence],
  );

  useEffect(() => {
    if (!filtered.length) return;
    if (!selectedKey || !filtered.some((r) => r.record_key === selectedKey)) {
      setSelectedKey(filtered[0].record_key);
    }
  }, [filtered, selectedKey]);

  const index = Math.max(
    0,
    filtered.findIndex((r) => r.record_key === selectedKey),
  );
  const selected = filtered[index] || filtered[0] || null;
  const customWeights = preset !== "default";

  // Keep the URL hash synced to the selected candidate so any comparison can be shared directly.
  useEffect(() => {
    if (!selected?.key) return;
    const target = `#/huanuco/${selected.key}`;
    if (location.hash !== target) history.replaceState(null, "", target);
  }, [selected?.key]);

  // Clear per-cord/per-block spotlights whenever the user switches to a different quipu.
  useEffect(() => {
    setActiveBlock(null);
    setActivePair(null);
  }, [selected?.record_key]);

  const step = useCallback(
    (delta) => {
      if (!filtered.length) return;
      const next = (index + delta + filtered.length) % filtered.length;
      setSelectedKey(filtered[next].record_key);
    },
    [filtered, index],
  );

  // Keyboard navigation (Left/Right arrow) when not typing in an input or select.
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        step(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        step(1);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [step]);

  const categories = useMemo(
    () => computeCategoryLeaders(ranked, data?.weights || activeWeights, selected?.record_key, 3),
    [ranked, data?.weights, activeWeights, selected?.record_key],
  );

  const handlePreset = (id) => {
    setPreset(id);
    setWeights(presetWeights(id, data?.variables || {}, data?.weights || {}));
  };
  const handleSortByFamily = (familyId) => {
    if (preset === `family:${familyId}`) {
      handleReset();
      return;
    }
    setPreset(`family:${familyId}`);
    setWeights(familyPresetWeights(familyId, data?.weights || {}));
  };
  const handleWeightChange = (key, value) => {
    setPreset("custom");
    setWeights((prev) => ({ ...(prev || data?.weights || {}), [key]: value }));
  };
  const handleReset = () => {
    setPreset("default");
    setWeights({ ...(data?.weights || {}) });
  };
  const handleSelectCriterion = (id) => {
    setCriterion(id);
    if (id !== "s_blocks12") setActiveBlock(null);
    if (id !== "s_align") setActivePair(null);
  };

  const resolveModel = useCallback(
    (world) =>
      resolveCriterionHighlight(world.nodes, criterion, {
        side: "model",
        evidence: selected?.evidence ?? null,
        activeBlock,
        activePair,
      }),
    [criterion, selected?.evidence, activeBlock, activePair],
  );

  const resolveCandidate = useCallback(
    (world) =>
      resolveCriterionHighlight(world.nodes, criterion, {
        side: "candidate",
        evidence: selected?.evidence ?? null,
        activeBlock,
        activePair,
      }),
    [criterion, selected?.evidence, activeBlock, activePair],
  );

  if (error) return <p className="hv-error">The Level 1 Huánuco ranking is unavailable: {error}</p>;
  if (!data) return <p className="hv-note">Loading Huánuco comparison…</p>;

  const evaluableCount = ranked.filter((r) => r.gates?.C1_evaluable).length;
  const selectedTitle = selected ? labelOf(selected) : "";
  const align = selected?.evidence?.s_align;
  const blocks = selected?.evidence?.s_blocks12;

  return (
    <section className="hv-eq hc-root" aria-label="Full-quipu comparison against Huánuco">
      <RankingBar
        query={query}
        setQuery={setQuery}
        preset={preset}
        onPreset={handlePreset}
        onSortByFamily={handleSortByFamily}
        index={index}
        total={filtered.length}
        onStep={step}
        filters={{
          onlyEvaluable,
          setOnlyEvaluable,
          onlyStrong,
          setOnlyStrong,
          onlyAccounting,
          setOnlyAccounting,
          onlyWithEvidence,
          setOnlyWithEvidence,
        }}
      />

      {!selected ? (
        <p className="hr-empty-note">No quipus match the current search or filters.</p>
      ) : (
        <>
          <div className="hv-eq-grid">
            <article className="hv-card">
              <header>
                <h2>
                  <i className="key a" aria-hidden="true" />
                  Huánuco · QU1001
                </h2>
                <span>26 pendants · total 4,028 · 1549 reference</span>
              </header>
              <div className="hv-frame">
                <Preview
                  url="/huanuco-all.glb"
                  label="Huánuco reference quipu"
                  dark={dark}
                  resolveHighlight={resolveModel}
                  fitFocus
                />
                <Preview
                  url="/huanuco-all.glb"
                  label="Huánuco (whole quipu)"
                  dark={dark}
                  resolveHighlight={resolveModel}
                  shade
                  className="hv-inset"
                />
              </div>
            </article>

            <article className="hv-card">
              <header>
                <h2>
                  <i className="key b" aria-hidden="true" />
                  {selectedTitle}
                </h2>
                <span>
                  {[
                    selected.cord_count != null ? `${selected.cord_count} cords` : null,
                    selected.provenance || "Provenance not recorded",
                    selected.alias,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </header>
              <div className="hv-frame">
                {selected.key && (
                  <>
                    <Preview
                      url={`/${selected.key}.glb`}
                      label={`3D model of ${selectedTitle}`}
                      dark={dark}
                      resolveHighlight={resolveCandidate}
                      fitFocus
                    />
                    <Preview
                      url={`/${selected.key}.glb`}
                      label={`${selectedTitle} (whole quipu)`}
                      dark={dark}
                      resolveHighlight={resolveCandidate}
                      shade
                      className="hv-inset"
                    />
                  </>
                )}
              </div>
              {selected.key && (
                <a className="sim-open" href={recordHref({ key: selected.key, group: null })}>
                  Open {selected.okr_id} in 3D →
                </a>
              )}
            </article>

            <CriterionPanel
              selected={selected}
              evaluableCount={evaluableCount}
              corpusMedian={medians.S_f}
              weights={activeWeights}
              criterion={criterion}
              onSelectCriterion={handleSelectCriterion}
              activeBlock={activeBlock}
              onSelectBlock={setActiveBlock}
              activePair={activePair}
              onSelectPair={setActivePair}
              onJumpDown={() => detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              customWeights={customWeights}
            />
          </div>

          <div className="hc-top-strip" aria-label="Top ranked candidates">
            <span className="hc-strip-label">Top matches</span>
            <ol className="hc-top-pills">
              {filtered.slice(0, 10).map((row) => {
                const active = row.record_key === selected.record_key;
                return (
                  <li key={row.record_key}>
                    <button
                      type="button"
                      className={`hc-top-pill${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => setSelectedKey(row.record_key)}
                    >
                      <span className="mono">#{row.rank ?? "—"}</span>
                      <strong>{row.okr_id}</strong>
                      <small className="mono">{fmt(row.S_f)}</small>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="hc-below" ref={detailsRef}>
            <section className="hc-charts-row" aria-label="Visual similarity summary">
              <FamilyRadarChart
                selected={selected}
                medians={medians}
                weights={activeWeights}
                onSelectFamily={handleSortByFamily}
              />
              <CorpusDistributionChart ranked={ranked} selected={selected} corpusMedian={medians.S_f} />
            </section>

            <CategoryLeaders
              categories={categories}
              selectedKey={selected.record_key}
              activeSort={preset}
              onPickQuipu={(key) => {
                setSelectedKey(key);
                scrollStageTop();
              }}
              onSortByFamily={handleSortByFamily}
            />

            <VariablesBreakdown
              selected={selected}
              varsMeta={varsMeta}
              weights={activeWeights}
              medians={medians.byVar}
              preset={preset}
              onPreset={handlePreset}
              onWeightChange={handleWeightChange}
              onReset={handleReset}
            />

            <section className="hc-section" aria-labelledby="deep-evidence-title">
              <header className="hc-section-head">
                <div>
                  <h2 id="deep-evidence-title">Structural evidence for {selectedTitle}</h2>
                  <p>
                    Exact cord-by-cord alignment and 12-block segmentation comparing {selectedTitle} against Huánuco
                    1549.
                  </p>
                </div>
                <div className="hr-tabs" role="tablist" aria-label="Structural evidence tables">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={evidenceTab === "align"}
                    onClick={() => setEvidenceTab("align")}
                  >
                    Cord alignment
                    {align && align.n_aligned > 0 && (
                      <small className="mono">
                        {align.n_within_T9}/{align.n_aligned}
                      </small>
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={evidenceTab === "blocks"}
                    onClick={() => setEvidenceTab("blocks")}
                  >
                    12 service blocks
                    {blocks && <small className="mono">B01–B12</small>}
                  </button>
                </div>
              </header>

              {evidenceTab === "align" ? (
                <CordAlignmentTable
                  align={align}
                  recordTitle={selectedTitle}
                  activePair={activePair}
                  onSelectPair={(pair) => {
                    setCriterion("s_align");
                    setActivePair(pair);
                    if (pair) scrollStageTop();
                  }}
                />
              ) : (
                <>
                  <ServiceBlocksChart
                    blocks={blocks}
                    activeBlock={activeBlock}
                    onSelectBlock={(blk) => {
                      setCriterion("s_blocks12");
                      setActiveBlock(blk);
                      scrollStageTop();
                    }}
                  />
                  <ServiceBlocksTable blocks={blocks} recordTitle={selectedTitle} />
                </>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
