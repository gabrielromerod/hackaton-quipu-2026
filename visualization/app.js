"use strict";

const data = JSON.parse(document.getElementById("payload").textContent);
const byId = (id) => document.getElementById(id);
const format = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const number = (value) => (value == null ? "Unavailable" : format.format(value));
const percent = (value) => (value == null ? "Unavailable" : `${number(value * 100)}%`);
const names = {
  missing_group: "Group ID unavailable",
  fragmented_group: "Group ID appears in multiple runs",
  tied_order: "Recorded order tied",
  order_gap_inside_group: "Gap in recorded order",
  no_knots: "No accepted numeric value (no knots)",
  omitted_knots: "Knots omitted",
  invalid_contribution: "Invalid knot contribution",
  available: "Available",
  complete: "Complete",
  partial: "Partial",
  absent: "Absent",
  not_applicable: "No following group",
  illustrative: "Illustrative",
  unavailable: "Unavailable",
  conflict: "Conflicting source values",
};
const label = (status) => names[status] || status;
const title = (item) => [item.quipu_id, item.okr_id].filter(Boolean).join(" / ");
const range = (group) =>
  group.first_order === group.last_order ? `#${group.first_order}` : `#${group.first_order}–${group.last_order}`;
const ids = new Map();
const recordList = Object.values(data.records).filter((item) => item.source !== "event-reference");
const demoOrder = new Map(data.demo_candidates.map((record, index) => [record.key, index]));
recordList.sort(
  (a, b) => (demoOrder.get(a.key) ?? 1000) - (demoOrder.get(b.key) ?? 1000) || a.key.localeCompare(b.key),
);
const audit = data.pair_audit;
const specialized = data.specialized_ensemble;
const proposedMatches = new Map(
  Object.entries(specialized?.records || {}).map(([key, entry]) => [
    key,
    entry.weighted.pair_windows.filter((pair) => pair.status === "match").length,
  ]),
);
const contrastInks = ["#26639c", "#b95233", "#2d795d", "#7b499c", "#835909", "#a3406b"];

let record, selection, cords, children, fallbackCords;
let boundaryPreference = specialized?.primary_method || "none";

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function button(text, className, action) {
  const node = element("button", className, text);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function table(rows) {
  const result = element("table", "detail-table");
  const body = result.createTBody();
  for (const [name, value] of rows) {
    const tr = body.insertRow();
    const th = element("th", "", name);
    th.scope = "row";
    tr.append(th, element("td", "", value));
  }
  return result;
}

function renderList() {
  const query = byId("query").value.trim().toLowerCase();
  const filter = byId("filter").value;
  const rows = recordList.filter((item) => {
    const fields = [title(item), item.alias, item.provenance].filter(Boolean).join(" ").toLowerCase();
    return (
      fields.includes(query) &&
      (filter === "all" ||
        (filter === "pair" && item.pair_count) ||
        (filter === "proposed" && proposedMatches.get(item.key)) ||
        (filter === "full" && item.full_count) ||
        (filter === "missing" && item.missing_values) ||
        (filter === "color" && item.uncertain_colors) ||
        (filter === "empty" && !item.pendants))
    );
  });
  byId("record-count").textContent = `${rows.length} archaeological records`;
  const output = byId("record-list");
  output.replaceChildren();
  for (const item of rows) {
    const row = button(title(item), "record-button", () => openRecord(item.key));
    row.setAttribute("aria-current", String(record?.key === item.key));
    const matches =
      filter === "proposed"
        ? `${proposedMatches.get(item.key)} proposed pair matches`
        : `${item.pair_count} catalog pair matches`;
    row.append(element("small", "", `${item.pendants} pendants · ${matches}`));
    output.append(row);
  }
  if (!rows.length) output.append(element("p", "minor", "No records match these filters."));
}

function ruleWindows() {
  const rule = byId("rule").value;
  if (rule === "mirror") return mirrorFamily()?.rows || [];
  if (rule === "subtotal") return audit.subtotals.windows[record.key] || [];
  return rule === "full" ? record.full_windows : record.pair_windows;
}

function mirrorFamily() {
  return audit?.families.find((family) => family.record === record.key);
}

function chooseInitial() {
  const rows = ruleWindows();
  const rule = byId("rule").value;
  const preferred = byId("rule").value === "pair" && data.demo_candidates.find((item) => item.key === record.key);
  const favoredGroups = preferred
    ? preferred.groups
    : rule === "subtotal" && record.key === audit.incahuasi
      ? [16, 17]
      : null;
  const candidate = favoredGroups && rows.find((row) => row.groups.every((group, i) => group + 1 === favoredGroups[i]));
  const window =
    candidate ||
    rows.find((row) => row.status === "match") ||
    rows.find((row) => row.status === "incomplete") ||
    rows[0];
  selection = window ? { window } : record.groups.length ? { group: 0 } : {};
}

function openRecord(key, rule) {
  record = data.records[key];
  if (!record) return;
  byId("case-summary").hidden = true;
  if (rule) byId("rule").value = rule;
  cords = new Map(record.cords.map((cord) => [cord.cord_id, cord]));
  children = new Map();
  fallbackCords = [];
  for (const cord of record.cords) {
    if (cord.okr_level === 1) continue;
    if (cord.parent_cord_id && cords.has(cord.parent_cord_id)) {
      const branches = children.get(cord.parent_cord_id) || [];
      branches.push(cord);
      children.set(cord.parent_cord_id, branches);
    } else fallbackCords.push(cord);
  }
  for (const branch of children.values())
    branch.sort((a, b) => a.recorded_order - b.recorded_order || a.cord_id.localeCompare(b.cord_id));
  const isReference = key === data.reference_record;
  byId("record-type").textContent = isReference ? "Modern reconstruction" : "Archaeological record";
  byId("record-title").textContent = title(record);
  byId("record-meta").textContent =
    [record.alias, record.provenance, record.museum].filter(Boolean).join(" · ") || "Inventory metadata unavailable";
  byId("stats").replaceChildren(
    ...[
      ["Pendants", record.pendants],
      ["Missing values", record.missing_values],
      ["Uncertain colors", record.uncertain_colors],
      ["Pair matches", record.pair_count],
    ].map(([name, value]) => {
      const stat = element("div", "stat");
      stat.append(element("strong", "", number(value)), element("span", "", name));
      return stat;
    }),
  );
  chooseInitial();
  renderList();
  renderDiagram();
  renderWindows();
  renderDetails();
  renderNeighbors();
  renderUnplaced();
  renderSegmentationRecord();
}

function threadFill(expression) {
  const palette = data.palette;
  if (palette[expression]) return palette[expression].hex;
  const colors =
    expression
      ?.match(/[A-Z0-9]+/g)
      ?.map((code) => palette[code]?.hex)
      .filter(Boolean) || [];
  if (colors.length >= 2) return `linear-gradient(90deg, ${colors.join(", ")})`;
  return colors[0] || "#5f7464";
}

function renderDiagram() {
  const box = byId("diagram");
  const overlay = byId("segmentation-overlay");
  const fits = segmentationOptions(record.key);
  for (const option of overlay.options) {
    if (option.value !== "none") option.disabled = !fits[option.value];
  }
  overlay.value = activeSegmentationMode(fits);
  const segmented = fits[overlay.value];
  const boundaries = new Map(
    (segmented?.cuts || []).map((cut) => [
      cut.right,
      cut.catalog === 1 ? "agrees" : cut.catalog === 0 ? "additional" : "unverified",
    ]),
  );
  byId("segmentation-overlay-label").hidden = !Object.values(fits).some(Boolean);
  byId("segmentation-overlay-note").hidden = !segmented;
  const contrast = data.color_contrast?.[record.key];
  const minimized = contrast && byId("color-mode").value === "minimum";
  const colorSummary = byId("color-mode-description");
  byId("color-mode-label").hidden = !contrast;
  colorSummary.hidden = !minimized;
  if (minimized) {
    colorSummary.textContent = `${number(contrast.observed_expressions)} recorded expressions → ${number(contrast.minimum_classes)} display colors. Preserves ${number(contrast.observed_changes)} observed changes between neighboring pendants.`;
    if (contrast.observed_boundary_changes) {
      colorSummary.textContent += ` Catalog boundary changes alone require ${number(contrast.boundary_classes)}.`;
    }
  }
  const ribbon = element("div", "ribbon");
  ids.clear();
  const states = new Map();
  const priority = ["ruled_out_incomplete", "incomplete", "match"];
  for (const w of ruleWindows()) {
    if (!priority.includes(w.status)) continue;
    for (const [i, group] of w.groups.entries()) {
      if (w.sums && !w.sums[i].subtotal_compatible) continue;
      if (priority.indexOf(w.status) > priority.indexOf(states.get(group))) states.set(group, w.status);
    }
  }
  for (const group of record.groups) {
    const groupNode = element("div", "group");
    groupNode.dataset.state = states.get(group.index) || "";
    groupNode.dataset.group = group.index;
    const groupLabel = group.source_group_id == null ? "?" : `G${group.number}`;
    const heading = button(groupLabel, "group-label", () => select({ group: group.index }));
    heading.setAttribute("aria-label", `Group ${group.number}, ${range(group)}`);
    heading.title = `Group ${group.number} · ${range(group)}`;
    groupNode.append(heading);
    const line = element("div", "cords");
    for (const id of group.cord_ids) {
      const cord = cords.get(id);
      const marker = button(null, "cord", () => select({ cord: id, group: group.index }));
      const boundary = boundaries.get(id);
      const boundaryLabel =
        boundary === "agrees"
          ? " · Proposed boundary agrees with catalog"
          : boundary === "additional"
            ? " · Proposed boundary inside a catalog group"
            : boundary
              ? " · Proposed boundary with catalog grouping unavailable"
              : "";
      const displayClass = minimized && cord.color_status === "complete" ? contrast.mapping[cord.color_pattern] : null;
      const displayLabel = displayClass == null ? "" : ` · display color ${displayClass + 1}`;
      marker.title = `#${cord.recorded_order} · ${number(cord.total_value)} · ${cord.color_pattern || "Color unavailable"}${displayLabel}${boundaryLabel}`;
      marker.setAttribute(
        "aria-label",
        `Cord ${cord.recorded_order}, value ${number(cord.total_value)}, color ${cord.color_pattern || "unavailable"}${displayLabel}${boundaryLabel}`,
      );
      marker.dataset.cord = id;
      if (boundary) marker.dataset.boundary = boundary;
      const cordTop = cord.okr_classification === "T";
      const strand = element(
        "span",
        `strand${cordTop ? " top" : ""}${cord.color_status === "complete" ? "" : " uncertain"}`,
      );
      const fill =
        displayClass == null ? "#7d8079" : contrastInks[displayClass] || `hsl(${displayClass * 137.508} 60% 34%)`;
      strand.style.setProperty("--thread-fill", minimized ? fill : threadFill(cord.color_pattern));
      const value = cord.total_value == null ? "∅" : String(cord.total_value);
      marker.append(
        element("span", "ord", cord.recorded_order),
        strand,
        element("span", `value${cord.total_value == null ? " missing" : ""}`, value),
      );
      for (const [index, child] of (children.get(id) || []).slice(0, 4).entries()) {
        const branch = element("span", `branch${cordTop ? " up" : ""}`);
        branch.style.setProperty("--width", `${6 + index * 3}px`);
        branch.style.setProperty("--top", `${65 + index * 11}px`);
        branch.style.borderColor = threadFill(child.color_pattern).startsWith("#")
          ? threadFill(child.color_pattern)
          : "#46594d";
        marker.append(branch);
      }
      ids.set(id, marker);
      line.append(marker);
    }
    groupNode.append(line);
    ribbon.append(groupNode);
  }
  box.replaceChildren(
    record.groups.length ? ribbon : element("p", "empty", "No level-one cords are available in this record."),
  );
  box.scrollLeft = 0;
  paintSelection();
  scrollToSelection();
}

function paintSelection() {
  const activeGroups = selection.window?.groups || (selection.group == null ? [] : [selection.group]);
  for (const node of byId("diagram").querySelectorAll(".group")) {
    node.classList.toggle("selected", activeGroups.includes(Number(node.dataset.group)));
  }
  for (const [id, node] of ids) {
    node.setAttribute("aria-pressed", String(selection.cord === id));
    node.classList.toggle(
      "document-match",
      Boolean(
        selection.documentRun?.cord_ids.includes(id) ||
        selection.nestedCordIds?.includes(id) ||
        selection.research?.ids.includes(id),
      ),
    );
  }
  const selectedWindow = ruleWindows().indexOf(selection.window);
  for (const node of byId("matches").querySelectorAll(".window-button")) {
    node.setAttribute("aria-pressed", String(Number(node.dataset.window) === selectedWindow));
  }
}

function scrollToSelection() {
  const index = selection.group ?? selection.window?.groups[0];
  const target =
    ids.get(
      selection.cord ||
        selection.documentRun?.cord_ids[0] ||
        selection.nestedCordIds?.[0] ||
        selection.research?.ids[0],
    ) || byId("diagram").querySelector(`[data-group="${index}"]`);
  if (target) {
    const viewport = byId("diagram");
    const box = viewport.getBoundingClientRect();
    const item = target.getBoundingClientRect();
    if (item.left < box.left || item.right > box.right) viewport.scrollLeft += item.left - box.left - 16;
  }
}

function select(value, scroll = false) {
  selection = value;
  paintSelection();
  if (scroll) scrollToSelection();
  renderDetails();
}

function windowLabel(window) {
  return window.groups.map((index) => `G${record.groups[index].number}`).join(" · ");
}

function renderWindows() {
  renderProposedPairs();
  const rule = byId("rule").value;
  const descriptions = {
    full: "Four consecutive multi-cord groups plus two singleton groups, with room for one intervening group. All six totals must be available.",
    pair: "Two neighboring multi-cord groups with complete values and a combined total of at least 20. The first contributes 53.33% or 57.97% ±4 percentage points.",
    mirror:
      "Compare the values cord by cord across repeated neighboring two-cord groups with distinct color sequences. Green means the sum of absolute differences is at most one.",
    subtotal:
      "Among Huánuco pair matches, inspect groups whose first value equals the sum of the remaining cords within 2%.",
  };
  byId("rule-description").textContent = descriptions[rule];
  const rows = ruleWindows();
  const output = byId("matches");
  output.replaceChildren();
  const marker = rule === "mirror" ? mirrorFamily()?.marker : null;
  const reconciliation = rule === "mirror" ? mirrorFamily()?.reconciliation : null;
  if (marker) {
    const group = record.groups.find((g) => g.cord_ids.includes(marker.cord_id));
    output.append(
      button(`Inspect recorded marker · #${marker.order}`, "window-button", () =>
        select({ cord: marker.cord_id, group: group.index }, true),
      ),
    );
  }
  for (const section of reconciliation?.sections || []) {
    output.append(
      button(`Compare summary with details · ${section.label.toLowerCase()}`, "window-button", () =>
        select({ section }),
      ),
    );
  }
  const statusOrder = ["match", "incomplete", "ruled_out_incomplete", "outside_tolerance", "below_minimum"];
  const display = rows
    .map((window, index) => ({ window, index }))
    .sort((a, b) => statusOrder.indexOf(a.window.status) - statusOrder.indexOf(b.window.status));
  for (const { window, index } of display) {
    const state = window.sums
      ? `${window.count} subtotal-compatible groups`
      : {
          match: "Match",
          incomplete: "Incomplete values",
          ruled_out_incomplete: "Ruled out with missing values",
          outside_tolerance: "Outside tolerance",
          below_minimum: "Below minimum sum",
        }[window.status];
    const row = button(`${windowLabel(window)} · ${state}`, "window-button", () => select({ window }, true));
    row.dataset.kind = window.status;
    row.dataset.window = index;
    row.setAttribute("aria-pressed", String(window === selection.window));
    row.append(element("small", "", window.groups.map((i) => range(record.groups[i])).join(" / ")));
    output.append(row);
  }
  if (!rows.length)
    output.append(element("p", "minor", "No group sequence meets the positional requirements for this rule."));
}

function renderDetails() {
  const output = byId("details");
  output.replaceChildren();
  if (selection.nestedNode) {
    renderNestedDetails(output);
    return;
  }
  if (selection.research) {
    const { rows, note, actions, source } = selection.research;
    output.append(table(rows));
    if (note) output.append(element("p", "evidence-note minor", note));
    for (const action of actions || []) output.append(button(action.label, "detail-button", action.open));
    if (source) {
      const link = element("a", "detail-button minor", source.label);
      link.href = source.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      output.append(link);
    }
    return;
  }
  if (selection.documentRun) {
    const run = selection.documentRun;
    const rows = [
      ["Recorded orders", run.orders.join(", ")],
      ["Recorded values", run.values.map(number).join(", ")],
    ];
    if (run.color) {
      rows.push(
        ["Recorded color expression", run.color],
        ["Catalog group with these exact cords", run.recorded_group ? "Present" : "Unavailable as a separate group"],
        ["Recorded attachment codes", run.sides.map((s) => s || "Unavailable").join(", ")],
      );
      if (run.values.every((v) => v != null)) {
        const maximum = Math.max(...run.values);
        const winners = run.values.map((value, i) => (value === maximum ? i + 1 : null)).filter(Boolean);
        rows.push(["Position of the largest value", winners.join(", ")]);
      }
    }
    output.append(table(rows), element("p", "minor", selection.documentExplanation));
    return;
  }
  if (selection.branch) {
    const b = selection.branch;
    output.append(
      table([
        ["First pendant / subsidiary", `${number(b.values[0])} / ${number(b.values[1])}`],
        ["Second pendant / subsidiary", `${number(b.values[2])} / ${number(b.values[3])}`],
        ["First pendant share", percent(b.features[0])],
        ["First subsidiary / pendant", percent(b.features[1])],
        ["Second subsidiary / pendant", percent(b.features[2])],
        ["Largest deviation from Huánuco", `${number(b.distance * 100)} pp`],
      ]),
    );
    for (const index of [0, 2]) {
      const id = b.cord_ids[index];
      const group = record.groups.find((g) => g.cord_ids.includes(id));
      output.append(
        button(`Inspect pendant #${cords.get(id).recorded_order} and subsidiary`, "detail-button", () =>
          select({ cord: id, group: group.index }, true),
        ),
      );
    }
    return;
  }
  if (selection.cord) {
    const c = cords.get(selection.cord);
    const group = record.groups[selection.group];
    output.append(
      table([
        ["Cord ID", c.cord_id],
        ["Recorded order", c.recorded_order],
        ["Level", c.okr_level],
        ["Value", c.total_value == null ? label(c.value_status) : number(c.total_value)],
        ["Ascher expression", `${c.color_pattern ?? "Unavailable"} · ${label(c.color_status)}`],
        ["Source group ID", (c.okr_level === 1 ? group?.source_group_id : c.okr_group_id) || "Unavailable"],
        ["Parent cord", c.parent_cord_id ?? (c.okr_level === 1 ? "Primary cord" : "Unavailable")],
        ["Classification", c.okr_classification ?? "Unavailable"],
      ]),
    );
    if (c.source_measurement) {
      output.append(
        table([
          ["Source length (cm)", number(c.source_measurement.length_cm)],
          ["Source attachment (cm)", number(c.source_measurement.attachment_cm)],
        ]),
        element("p", "minor", "Raw source measurements. Recorded zeros are displayed as supplied."),
      );
    }
    const marker = mirrorFamily()?.marker;
    if (marker?.cord_id === c.cord_id) output.append(element("p", "minor", marker.note));
    const branch = children.get(c.cord_id) || [];
    const subtotal = data.branch_similarity?.subsidiary_subtotals.examples.find(
      (item) => item.record === record.key && item.cord_id === c.cord_id,
    );
    if (subtotal) {
      output.append(
        element(
          "p",
          "minor",
          `Subsidiary sum · ${subtotal.children.map(number).join(" + ")} = ${number(subtotal.parent)} (same as the pendant).`,
        ),
      );
    }
    for (const child of branch)
      output.append(
        button(`Subsidiary #${child.recorded_order} · ${number(child.total_value)}`, "detail-button", () =>
          select({ cord: child.cord_id, group: selection.group }),
        ),
      );
    const parent = cords.get(c.parent_cord_id);
    if (parent)
      output.append(
        button(`Parent #${parent.recorded_order}`, "detail-button", () =>
          select({ cord: parent.cord_id, group: selection.group }),
        ),
      );
    return;
  }
  if (selection.section) {
    const section = selection.section;
    output.append(
      table([
        ["Section", section.label],
        ["Summary / observed detail", `${number(section.header_total)} / ${number(section.observed_total)}`],
        ...section.columns.map((c) => [
          `Summary cord #${c.header_order}`,
          c.missing_orders.length
            ? `${number(c.header_value)} − ${number(c.known_subtotal)} = ${number(c.conditional_residual)} required across ${c.missing_orders.map((n) => `#${n}`).join(" and ")}`
            : `${number(c.header_value)} = ${number(c.known_subtotal)} observed`,
        ]),
      ]),
    );
    const reconciliation = mirrorFamily().reconciliation;
    if (
      section.columns.some((column) =>
        reconciliation.published_assumptions.some((a) => column.missing_orders.includes(a.order)),
      )
    ) {
      output.append(
        element(
          "p",
          "minor",
          "The Aschers hypothesized 52 for each of the two broken cords. Both catalog values remain unavailable.",
        ),
      );
    }
    const source = element("a", "minor", "Ascher and Ascher, AS156");
    source.href = reconciliation.source;
    output.append(source);
    return;
  }
  if (selection.window) {
    const w = selection.window;
    const rows = [["Groups", windowLabel(w)]];
    if (w.values) {
      rows.push(
        ["Ordered values", w.values.map((v) => `(${v.map(number).join(", ")})`).join(" / ")],
        ["Sum of per-cord differences", number(w.distance)],
        [
          "Color sequences",
          mirrorFamily()
            .palettes.map((v) => v.join(", "))
            .join(" / "),
        ],
      );
    } else if (w.sums) {
      for (const [index, group] of w.sums.entries()) {
        rows.push([
          `G${record.groups[w.groups[index]].number} first cord / remainder`,
          `${number(group.head)} / ${group.components.map(number).join(" + ")} = ${number(group.remainder)}`,
        ]);
      }
      rows.push(["Raw group sums", w.totals.map(number).join(" / ")]);
    } else {
      rows.push(
        ["Group totals", w.totals.map(number).join(" + ")],
        ["Compatible profiles", w.profiles.length ? w.profiles.join(", ") : "None established"],
      );
    }
    if ("first_share" in w)
      rows.push(
        ["First group share", percent(w.first_share)],
        [
          "Color at boundary",
          w.boundary_color_change == null
            ? "Unavailable"
            : w.boundary_color_change
              ? "Expression changes"
              : "Same expression",
        ],
      );
    if (w.share_bound) {
      rows.push(
        ["Known amounts", w.groups.map((i) => number(record.groups[i].observed_sum)).join(" / ")],
        [
          "Possible first share",
          `${percent(w.share_bound.minimum)}–${percent(w.share_bound.maximum)} with nonnegative missing values`,
        ],
      );
    }
    if ("state_total" in w) {
      rows.push(["State-shaped / local-shaped totals", `${number(w.state_total)} / ${number(w.local_total)}`]);
      for (const [profile, errors] of Object.entries(w.profile_errors || {})) {
        rows.push([
          `${profile} deviations`,
          `${number(errors[0] * 100)} pp group · ${number(errors[1] * 100)} pp balance`,
        ]);
      }
    }
    output.append(table(rows));
    for (const index of w.groups) {
      const group = record.groups[index];
      const missing = group.size - group.known_values;
      output.append(
        button(`G${group.number} · ${range(group)}${missing ? ` · ${missing} missing` : ""}`, "detail-button", () =>
          select({ group: index }, true),
        ),
      );
    }
    return;
  }
  if (selection.group != null) {
    const g = record.groups[selection.group];
    output.append(
      table([
        ["Group and orders", `G${g.number} · ${range(g)}`],
        ["Source group ID", g.source_group_id ?? "Unavailable"],
        ["Complete total", number(g.total)],
        ["Observed subtotal", number(g.observed_sum)],
        ["Values available", `${g.known_values} / ${g.size}`],
        ["Complete color expressions", `${g.complete_colors} / ${g.size}`],
        [
          "Recorded spacing after group",
          g.spacing_cm == null
            ? label(g.spacing_status)
            : `${number(g.spacing_cm)} cm${g.spacing_status === "illustrative" ? " · illustrative" : ""}`,
        ],
        ["Order or grouping notes", g.issues.map(label).join(", ") || "None recorded"],
      ]),
    );
    const missing = g.cord_ids.filter((id) => cords.get(id).total_value == null);
    for (const id of missing)
      output.append(
        button(`Missing value at #${cords.get(id).recorded_order}`, "detail-button", () =>
          select({ group: g.index, cord: id }, true),
        ),
      );
    return;
  }
  output.append(element("p", "minor", "Select a group or cord to inspect its source fields."));
}

function renderNeighbors() {
  const output = byId("neighbors");
  const list = element("ul");
  for (const hit of record.neighbors) {
    const item = element("li");
    item.append(
      button(title(data.records[hit.record]), "link-button", () => openRecord(hit.record)),
      document.createTextNode(` · cosine ${number(hit.score)}`),
      element("p", "minor", hit.terms.map(([feature]) => feature).join(" · ")),
    );
    list.append(item);
  }
  output.replaceChildren(record.neighbors.length ? list : element("p", "minor", "No feature neighbors are available."));
}

function renderUnplaced() {
  const output = byId("unplaced");
  output.replaceChildren(
    element(
      "p",
      "minor",
      `${record.cords.length} total cords. Branch marks show up to four direct subsidiaries. Select a cord to explore its full recorded branch.`,
    ),
  );
  for (const cord of fallbackCords)
    output.append(
      button(`Level ${cord.okr_level} · ${cord.cord_id}`, "detail-button", () => select({ cord: cord.cord_id })),
    );
}

byId("query").addEventListener("input", renderList);
byId("filter").addEventListener("change", () => {
  if (byId("filter").value === "proposed" && specialized) {
    boundaryPreference = specialized.primary_method;
    openRecord(record.key, "pair");
    return;
  }
  renderList();
});
byId("color-mode").addEventListener("change", renderDiagram);
byId("reference").addEventListener("click", () => openRecord(data.reference_record, "full"));
if (audit) {
  byId("rule").append(new Option("Alternating color pairs", "mirror"), new Option("Subtotal audit", "subtotal"));
  const cases = byId("audit-cases");
  cases.hidden = false;
  cases.append(
    button("Pachacamac · paired values", "record-button", () => openRecord(audit.pachacamac, "mirror")),
    button("Incahuasi · subtotal audit", "record-button", () => openRecord(audit.incahuasi, "subtotal")),
  );
}
if (data.branch_similarity) {
  byId("branches-panel").hidden = false;
  const list = byId("branch-matches");
  for (const hit of [data.branch_similarity.reference, ...data.branch_similarity.top]) {
    const title = hit.kh || "Huánuco reference";
    list.append(
      button(`${title} · #${hit.orders.join("–")} · ${number(hit.distance * 100)} pp`, "detail-button", () => {
        openRecord(hit.record, "pair");
        const group = record.groups.find((g) => g.cord_ids.includes(hit.cord_ids[0]));
        select({ branch: hit, group: group.index }, true);
        byId("details-heading").scrollIntoView({ block: "nearest" });
      }),
    );
  }
  list.append(element("p", "minor", "Examples of a pendant equaling the sum of its subsidiaries"));
  for (const example of data.branch_similarity.subsidiary_subtotals.examples) {
    list.append(
      button(
        `${example.kh} · #${example.order} · ${example.children.map(number).join(" + ")} = ${number(example.parent)}`,
        "detail-button",
        () => {
          openRecord(example.record, "pair");
          const cord = cords.get(example.cord_id);
          const group = record.groups.find((g) => g.cord_ids.includes(cord.cord_id));
          select({ cord: cord.cord_id, group: group.index }, true);
          byId("details-heading").scrollIntoView({ block: "nearest" });
        },
      ),
    );
  }
}
function nestedRefs(node) {
  return [...(node.ref ? [node.ref] : []), ...node.children.flatMap(nestedRefs)];
}

function selectNested(scenario, node, key) {
  const refs = nestedRefs(node);
  if (key !== record.key) openRecord(key, "pair");
  select(
    {
      nestedScenario: scenario,
      nestedNode: node,
      nestedCordIds: refs.filter((ref) => ref.record === record.key).map((ref) => ref.cord_id),
    },
    true,
  );
  byId("details-heading").scrollIntoView({ block: "nearest" });
}

function nestedRange(bounds) {
  if (!bounds) return "Unavailable";
  const [minimum, maximum] = bounds;
  if (maximum == null) return `At least ${number(minimum)}`;
  return minimum === maximum ? number(minimum) : `${number(minimum)}–${number(maximum)}`;
}

function renderNestedDetails(output) {
  const node = selection.nestedNode;
  const scenario = selection.nestedScenario;
  const down = byId("nested-direction").value === "down";
  const stipulated = node.kind === "model_target" ? "Model target" : "Recorded summary";
  const rows = [
    ["Level", node.label],
    ["Sum of recorded detail", number(node.observed_leaves ? node.observed_subtotal : null)],
    ["Unavailable detail values", number(node.missing_leaves)],
  ];
  if (node.stated != null) rows.push([stipulated, number(node.stated)]);
  if (!node.missing_leaves) {
    rows.push([
      "Recorded partials",
      `${node.children.map((part) => number(part.observed_subtotal)).join(" + ")} = ${number(node.observed_subtotal)}`,
    ]);
  }
  if (node.conflict) {
    rows.push(["Result", "Discrepancy"]);
    if (!node.missing_leaves) rows.push(["Stated amount minus sum", number(node.stated - node.observed_subtotal)]);
  } else if (down && node.feasible_range) {
    if (node.stated == null) rows.push(["Possible total", nestedRange(node.feasible_range)]);
    if (node.stated != null && node.missing_leaves)
      rows.push([
        "Amount across missing detail",
        `${number(node.stated)} − ${number(node.observed_subtotal)} = ${number(node.stated - node.observed_subtotal)}`,
      ]);
    rows.push(
      ...node.children.map((part) => {
        if (part.stated != null && part.missing_leaves)
          return [part.label, `Summary ${number(part.stated)} · Detail incomplete`];
        if (part.missing_leaves)
          return [part.label, `Recorded detail incomplete · Conditional ${nestedRange(part.feasible_range)}`];
        return [part.label, number(part.observed_subtotal)];
      }),
    );
  } else if (down) {
    rows.push(["Result", "Inconsistent constraints in this example"]);
  } else if (node.missing_leaves) {
    rows.push(["Possible sum of partials", nestedRange(node.subtotal_range)]);
  }
  output.append(table(rows), element("p", "minor", scenario.note));
  for (const key of new Set(nestedRefs(node).map((ref) => ref.record))) {
    if (key !== record.key)
      output.append(
        button(`Highlight ${title(data.records[key])}`, "detail-button", () => selectNested(scenario, node, key)),
      );
  }
  const source = element("a", "minor", "Accounting source");
  source.href = scenario.source;
  output.append(source);
}

if (data.nested_totals) {
  byId("nested-panel").hidden = false;
  const cases = byId("nested-case");
  const levels = byId("nested-level");
  let nodes;
  for (const [i, scenario] of data.nested_totals.entries()) cases.add(new Option(scenario.label, i));
  function currentCase() {
    return data.nested_totals[cases.value];
  }
  function fillLevels() {
    nodes = [];
    function add(node, path) {
      if (!node.children.length) return;
      nodes.push(node);
      levels.add(new Option(`${"— ".repeat(path.length)}${node.label}`, path.join(".")));
      node.children.forEach((child, i) => add(child, [...path, i]));
    }
    levels.replaceChildren();
    add(currentCase().tree, []);
    levels.value = currentCase().path.join(".");
  }
  function showNested() {
    const node = nodes[levels.selectedIndex];
    const refs = nestedRefs(node);
    const key = refs.some((ref) => ref.record === record.key) ? record.key : refs[0].record;
    selectNested(currentCase(), node, key);
  }
  cases.addEventListener("change", () => {
    fillLevels();
    showNested();
  });
  levels.addEventListener("change", showNested);
  byId("nested-direction").addEventListener("change", showNested);
  byId("nested-show").addEventListener("click", showNested);
  fillLevels();
}
if (data.documentary_patterns) {
  const evidence = data.documentary_patterns;
  const panel = byId("documentary-panel");
  const list = byId("documentary-matches");
  panel.hidden = false;
  function sourceLink(href, title) {
    const link = element("a", "minor", title);
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }
  function openRun(key, run, explanation) {
    openRecord(key, "pair");
    select({ documentRun: run, documentExplanation: explanation }, true);
    byId("details-heading").scrollIntoView({ block: "nearest" });
  }
  list.append(
    element(
      "p",
      "minor",
      "Santa · The published Santa study proposes a connection with the Corongo census. Highlighting uses the recorded cord colors.",
    ),
  );
  const positions = evidence.santa.maximum_position_study.santa;
  const complete = Object.values(positions).reduce((total, count) => total + count, 0);
  list.append(
    element(
      "p",
      "minor",
      `Position four holds the unique largest value in ${positions[4]} of ${complete} complete runs with a unique maximum.`,
    ),
    sourceLink(evidence.sources.santa.reference, "Published Santa and Corongo comparison"),
  );
  for (const entry of evidence.santa.santa) {
    const item = element("details", "document-record");
    item.append(
      element(
        "summary",
        "",
        `${entry.kh} · ${entry.catalog_six} catalog groups of six · ${entry.color_six} same-color runs of six`,
      ),
    );
    for (const run of entry.runs) {
      item.append(
        button(`#${run.orders[0]}–${run.orders.at(-1)} · ${run.color}`, "detail-button", () =>
          openRun(
            entry.record,
            run,
            "The six cords have the same recorded expression. The census link is a published proposal.",
          ),
        ),
      );
    }
    list.append(item);
  }
  const reference = evidence.huanuco.reference;
  list.append(element("p", "minor", "Huánuco · Search for the ordered proportions in the extractor segment."));
  list.append(sourceLink(evidence.sources.huanuco.reference, "Huánuco reference model"));
  list.append(
    button("Open Huánuco extractors and weavers", "detail-button", () =>
      openRun(reference.record, reference, "Modern reconstruction based on the 1549 testimony."),
    ),
  );
  for (const hit of evidence.huanuco.matches.extractors) {
    list.append(
      button(`${hit.kh} · ${hit.values.join(", ")}`, "detail-button", () =>
        openRun(hit.record, hit, "Exact scaled numeric pattern. The excerpt alone provides no historical label."),
      ),
    );
  }
}

function showResearch(key, evidence) {
  if (record.key !== key) openRecord(key, "pair");
  select({ research: evidence }, true);
}

function showCase(titleText, summary, metric) {
  byId("case-title").textContent = titleText;
  byId("case-description").textContent = summary;
  byId("case-metric").textContent = metric;
  byId("case-summary").hidden = false;
  byId("case-title").scrollIntoView({ block: "nearest" });
}

function showAccountingCase(index, direction) {
  byId("nested-panel").open = true;
  byId("nested-direction").value = direction;
  const picker = byId("nested-case");
  picker.value = index;
  picker.dispatchEvent(new Event("change"));
}

function renderGuides() {
  const output = byId("guided-cases");
  function guide(name, subject, detail, action) {
    const card = button(null, "guide-card", action);
    card.append(
      element("span", "guide-subject", subject),
      element("strong", "", name),
      element("span", "guide-detail", detail),
    );
    output.append(card);
  }
  if (data.nested_totals) {
    guide("Huánuco", "Model of labor services", "Follow the subtotal that differs from the proposal.", () => {
      showAccountingCase(0, "up");
      showCase(
        "Two blocks of the Huánuco model",
        "Compared blocks: 3,880. All 26 pendants: 4,028 including three outside the comparison. The proposal describes two blocks of 2,000.",
        "3,880 / 4,000",
      );
    });
    guide("Pachacamac", "Summary and missing detail", "One blank is constrained by a recorded total.", () => {
      showAccountingCase(2, "down");
      showCase(
        "One missing detail",
        "The Aschers’ proposed alignment links seven detail cords to a summary. The contents of the account remain unknown.",
        "350 − 300 = 50",
      );
    });
    guide("Puruchuco", "Accounting across quipus", "Find the recorded total on a second object.", () => {
      showAccountingCase(3, "up");
      showCase(
        "Three partials on one quipu, one total on another",
        "Use the buttons below the equation to switch between the partials on UR068 and the summary on UR067.",
        "56 + 57 + 43 = 156",
      );
    });
  } else {
    guide("Huánuco", "Modern reference", "Inspect the cords used by the comparison rule.", () =>
      openRecord(data.reference_record, "full"),
    );
  }
  const santa = data.documentary_patterns?.santa.santa.find((row) => row.kh === "KH0327");
  if (santa?.runs.length)
    guide("Santa", "Color and recorded order", "Compare two runs with a large fourth value.", () => {
      byId("documentary-panel").open = true;
      openRecord(santa.record, "pair");
      const run = santa.runs[0];
      select(
        {
          documentRun: run,
          documentExplanation:
            "The Corongo census link is a published hypothesis. The contents of the fourth position remain open.",
        },
        true,
      );
      showCase(
        "Six positions repeat across colors",
        "KH0327 has 15 same-color runs of six. Switch to the minimum palette to see the same boundaries with three display colors.",
        run.values.map(number).join(" · "),
      );
    });
  if (data.archive_retrieval?.length)
    guide("Incahuasi", "Published record pair", "Trace identical values across two quipus.", () => {
      const panel = byId("alignment-panel");
      panel.open = true;
      byId("alignment-pair").value = data.archive_retrieval.length - 1;
      renderAlignment();
      byId("alignment-results").querySelector(".alignment-row").click();
      panel.scrollIntoView({ block: "nearest" });
    });
  if (data.closure_study)
    guide("Opening and closing", "Huánuco motif", "Check the first and last two colored cords.", () => {
      byId("closure-panel").open = true;
      showClosure(data.closure_study.reference);
      showCase(
        "The closing pair repeats the opening colors",
        "The two numbers within each pair are equal. The amount rises from 400 per cord to 500 per cord.",
        "400, 400 → 500, 500",
      );
    });
  byId("guided").hidden = !output.children.length;
}

function renderAlignment() {
  const pair = data.archive_retrieval[byId("alignment-pair").value];
  const summary = pair.whole_group_order_control;
  const output = byId("alignment-results");
  const grid = element("div", "alignment-grid");
  grid.append(
    element("div", "alignment-header", `${pair.records[0]} · ${pair.pair[0]}`),
    element("div", "alignment-header", "Shared value"),
    element("div", "alignment-header", `${pair.records[1]} · ${pair.pair[1]}`),
  );
  const actions = pair.record_keys.map((key, index) => ({
    label: `Show in ${pair.records[index]}`,
    open: () => inspect(index),
  }));
  let active = 0;
  function inspect(side) {
    const spot = pair.alignment[active];
    showResearch(pair.record_keys[side], {
      ids: [pair.cord_ids[active][side]],
      rows: [
        [pair.records[0], `Cord #${spot[0]}`],
        ["Same recorded value", number(spot[2])],
        [pair.records[1], `Cord #${spot[1]}`],
      ],
      note: "Positions are aligned in order. Skipped cords remain visible in the record.",
      actions: actions.filter((_, i) => i !== side),
      source: {
        label: "Published case",
        url:
          pair.pair[0] === "UR266"
            ? "https://cdn-cms.f-static.com/uploads/410535/normal_5c089c5c8c5f3.pdf#page=51"
            : "https://doi.org/10.7183/1045-6635.26.4.512",
      },
    });
    showCase(
      "Published Incahuasi alignment",
      "These objects belong to a storehouse archive. The matching values establish a numerical correspondence. The specific goods for these two records remain unassigned.",
      `${number(spot[2])} ↔ ${number(spot[2])}`,
    );
  }
  for (const [i, match] of pair.alignment.entries()) {
    const row = button(null, "alignment-row", () => {
      active = i;
      for (const other of grid.querySelectorAll(".alignment-row"))
        other.setAttribute("aria-pressed", String(other === row));
      inspect(Number(record.key === pair.record_keys[1]));
    });
    row.setAttribute("aria-pressed", "false");
    row.append(
      element("span", "", `#${match[0]}`),
      element("strong", "", number(match[2])),
      element("span", "", `#${match[1]}`),
    );
    grid.append(row);
  }
  output.replaceChildren(
    element(
      "p",
      "evidence-note minor",
      `${number(summary.observed)} ordered matches in the unweighted check. Shuffling whole groups gives ${number(summary.null_mean)} on average. Select a row to highlight it on either quipu.`,
    ),
    grid,
  );
}

function showClosure(row, interior = false) {
  showResearch(row.record, {
    ids: row.cord_ids,
    rows: [
      [
        "Opening",
        `#${row.orders[0]}–${row.orders[1]} · ${row.values.slice(0, 2).map(number).join(", ")} · ${row.colors.slice(0, 2).join(", ")}`,
      ],
      [
        interior ? "Interior pair" : "Ending",
        `#${row.orders[2]}–${row.orders[3]} · ${row.values.slice(2).map(number).join(", ")} · ${row.colors.slice(2).join(", ")}`,
      ],
      [
        "Numeric detail",
        row.paired_equality
          ? "Both pairs contain two equal values"
          : "Equal positive values within both pairs are unconfirmed",
      ],
    ],
    note: interior
      ? "This pair repeats the opening inside the record. Its role remains unresolved."
      : "The comparison uses the ordered color expressions at both ends. The original numeric values remain visible.",
    source: row.kh ? null : { label: "Reference fiche", url: data.parameters.reference_source },
  });
}

function segmentationOptions(key) {
  const initial = data.segmentation?.records[key];
  const refined = data.refined_segmentation?.records[key];
  const ensemble = data.cross_calibrated_segmentation?.records[key];
  const weighted = data.specialized_ensemble?.records[key];
  return {
    baseline: initial?.baseline,
    model: initial,
    sequence: refined?.sequence,
    review: refined?.review,
    ensemble_peaks: ensemble?.ensemble_peaks,
    ensemble_review: ensemble?.review,
    weighted: weighted?.weighted,
    weighted_review: weighted?.weighted_review,
  };
}

function activeSegmentationMode(fits) {
  return fits[boundaryPreference] ? boundaryPreference : "none";
}

function inspectProposedBlocks(blocks, rows) {
  const ids = blocks.flatMap((block) => block.cord_ids);
  const missing = ids.map((id) => cords.get(id)).filter((cord) => cord.total_value == null);
  showResearch(record.key, {
    ids,
    proposed: true,
    rows: [...rows, ["Missing cord values", missing.map((cord) => `#${cord.recorded_order}`).join(", ") || "None"]],
    note: "This comparison uses proposed boundaries and the recorded cord values.",
  });
  byId("details-heading").scrollIntoView({ block: "nearest" });
}

function renderProposedPairs() {
  const panel = byId("proposed-pair-evidence");
  const output = byId("proposed-pairs");
  const fits = segmentationOptions(record.key);
  const chosen = byId("rule").value === "pair" ? fits[activeSegmentationMode(fits)] : null;
  const statuses = {
    match: "Huánuco-compatible ratio",
    incomplete: "Incomplete values",
    ruled_out_incomplete: "Ruled out with missing values",
  };
  const order = Object.keys(statuses);
  const windows = (chosen?.pair_windows || [])
    .filter((pair) => order.includes(pair.status))
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  panel.hidden = !windows.length;
  output.replaceChildren();
  for (const pair of windows) {
    const blocks = pair.groups.map((i) => chosen.blocks[i]);
    const spans = blocks.map((block) => `#${block.orders.join("–")}`).join(" / ");
    const proposal = button(`${statuses[pair.status]} · ${spans}`, "window-button", () => {
      const rows = [
        ["Proposed blocks", spans],
        ["Recorded totals", pair.totals.map(number).join(" + ")],
        ["Known subtotals", blocks.map((block) => number(block.observed_sum)).join(" + ")],
        ["First block share", percent(pair.first_share)],
        ["Result", statuses[pair.status]],
      ];
      const recorded = blocks.filter((block) =>
        record.groups.some(
          (group) =>
            !group.issues.length &&
            group.cord_ids.length === block.cord_ids.length &&
            group.cord_ids.every((id, index) => id === block.cord_ids[index]),
        ),
      ).length;
      rows.push(["Exact blocks recorded in catalog", `${recorded} / ${blocks.length}`]);
      if (pair.error != null)
        rows.push(["Distance to nearest Huánuco share", `${number(pair.error * 100)} percentage points`]);
      if (pair.share_bound)
        rows.push([
          "Possible first share",
          `${percent(pair.share_bound.minimum)}–${percent(pair.share_bound.maximum)}`,
        ]);
      inspectProposedBlocks(blocks, rows);
    });
    proposal.dataset.kind = pair.status;
    output.append(proposal);
  }
}

function renderSegmentationRecord() {
  const output = byId("segmentation-record");
  if (
    !data.segmentation &&
    !data.refined_segmentation &&
    !data.cross_calibrated_segmentation &&
    !data.specialized_ensemble
  )
    return;
  output.replaceChildren();
  const fits = segmentationOptions(record.key);
  const overlay = byId("segmentation-overlay");
  const mode = activeSegmentationMode(fits);
  const chosen = fits[mode];
  if (!chosen) {
    output.append(
      element(
        "p",
        "evidence-note minor",
        Object.values(fits).some(Boolean)
          ? "Select a boundary overlay to inspect proposed blocks."
          : "Boundary proposals are unavailable for this record.",
      ),
    );
    return;
  }
  const confirmed = chosen.cuts.filter((c) => c.catalog === 1).length;
  const unknown = chosen.cuts.filter((c) => c.catalog == null).length;
  const label = [...overlay.options].find((option) => option.value === mode).textContent;
  const checked =
    unknown === chosen.cuts.length && unknown
      ? "catalog boundaries unavailable for these cuts"
      : `${confirmed} agree with the catalog${unknown ? ` · ${unknown} with catalog grouping unavailable` : ""}`;
  output.append(
    element("p", "evidence-note", `${label} on ${title(record)} · ${chosen.cuts.length} suggested cuts · ${checked}.`),
  );
  const items = element("div", "window-list");
  for (const pair of chosen.pairs) {
    const blocks = pair.blocks.map((i) => chosen.blocks[i]);
    items.append(
      button(`Huánuco-compatible ratio · ${blocks.map((b) => b.orders.join("–")).join(" / ")}`, "window-button", () =>
        inspectProposedBlocks(blocks, [
          ["Block totals", blocks.map((b) => number(b.total)).join(" + ")],
          ["First block share", percent(pair.share)],
          ["Result", "Compatible ratio on proposed blocks"],
        ]),
      ),
    );
  }
  for (const block of chosen.blocks) {
    items.append(
      button(
        `#${block.orders.join("–")} · ${block.total == null ? "Incomplete total" : number(block.total)}`,
        "window-button",
        () =>
          inspectProposedBlocks(
            [block],
            [
              ["Recorded orders", block.orders.join("–")],
              ["Complete total", number(block.total)],
              ["Subtotal of known values", number(block.observed_sum)],
              ["Recorded values", `${block.known} / ${block.cord_ids.length}`],
            ],
          ),
      ),
    );
  }
  output.append(items);
}

function initializeSegmentation() {
  const report = data.segmentation;
  const refined = data.refined_segmentation;
  const ensemble = data.cross_calibrated_segmentation;
  if (!report && !refined && !ensemble && !specialized) return;
  const panel = byId("segmentation-panel");
  const output = byId("segmentation-results");
  const overlay = byId("segmentation-overlay");
  panel.hidden = false;
  const jump = byId("segmentation-jump");
  jump.hidden = false;
  jump.addEventListener("click", () => {
    panel.open = true;
    panel.scrollIntoView({ block: "start" });
  });
  overlay.addEventListener("change", () => {
    boundaryPreference = overlay.value;
    if (selection.research?.proposed) {
      chooseInitial();
      renderDetails();
    }
    renderDiagram();
    renderProposedPairs();
    renderSegmentationRecord();
  });
  if (specialized) {
    const result = byId("weighted-segmentation-results");
    const labels = { weighted: "14 specialists · learned weights", weighted_review: "14 specialists · review" };
    result.append(
      element(
        "p",
        "evidence-note minor",
        `Boundary agreement with catalog groups · ${number(specialized.edges)} labeled adjacent pairs.`,
      ),
      element(
        "p",
        "evidence-note minor",
        "These scores measure where the catalog splits cords. Historical meanings of the proposed blocks remain unassigned.",
      ),
      table(
        Object.entries(labels).map(([mode, label]) => {
          const stats = specialized.methods[mode];
          return [
            label,
            `F1 ${percent(stats.f1)} · Precision ${percent(stats.precision)} · Recall ${percent(stats.recall)}`,
          ];
        }),
      ),
    );
    const entries = Object.entries(specialized.records);
    const examples = entries.filter(
      ([key, entry]) =>
        data.records[key].pendants <= 70 &&
        entry.weighted.pair_windows.some((pair) => pair.status === "match") &&
        entry.weighted.pair_windows.some((pair) => pair.status === "incomplete"),
    );
    const example =
      examples.find(([key]) => data.records[key].okr_id === "KH0565") ||
      examples[0] ||
      entries.find(([key]) => data.records[key].okr_id === "KH0220");
    const missingGroups = entries.find(([key, entry]) => !entry.known_edges && data.records[key].okr_id === "KH0384");
    for (const [entry, caption] of [
      [example, "Compare proposed groups"],
      [missingGroups, "Inspect unavailable catalog groups"],
    ]) {
      if (!entry) continue;
      result.append(
        button(`${caption} · ${title(data.records[entry[0]])}`, "detail-button", () => {
          boundaryPreference = specialized.primary_method;
          openRecord(entry[0], "pair");
          byId("diagram-heading").scrollIntoView({ block: "nearest" });
        }),
      );
    }
  }
  if (ensemble) {
    const result = byId("ensemble-segmentation-results");
    const labels = {
      baseline: "Refined segmentation",
      ensemble: "Mean of four models",
      ensemble_peaks: "Cross-calibrated ensemble",
      review: "Ensemble review cuts",
    };
    result.append(
      element(
        "p",
        "evidence-note minor",
        `Exact cuts compared with the catalog · ${number(ensemble.test_records)} held-out records.`,
      ),
      table(
        Object.entries(ensemble.methods).map(([key, stats]) => [
          labels[key],
          `F1 ${percent(stats.f1)} · Precision ${percent(stats.precision)} · Recall ${percent(stats.recall)}`,
        ]),
      ),
    );
    const example = Object.keys(ensemble.records).find((key) => data.records[key].okr_id === "KH0220");
    if (example)
      result.append(
        button(`Compare ensemble cuts · ${title(data.records[example])}`, "detail-button", () => {
          boundaryPreference = "ensemble_peaks";
          openRecord(example, "pair");
          byId("diagram-heading").scrollIntoView({ block: "nearest" });
        }),
      );
  }
  if (refined) {
    const refinement = byId("refined-segmentation-results");
    const labels = {
      color_change: "Color-change rule",
      linear: "Linear model with the original features",
      trees_core: "Boosted trees with the original features",
      trees_extended: "Boosted trees with added features",
      sequence: "Refined segmentation",
      review: "Fewer cuts for review",
    };
    refinement.append(
      element(
        "p",
        "evidence-note minor",
        `Five held-out folds · ${number(refined.test_records)} records · ${number(refined.edges)} adjacent pairs with catalog labels.`,
      ),
      table(
        Object.entries(refined.methods).map(([key, result]) => [
          labels[key],
          `F1 ${percent(result.f1)} · Precision ${percent(result.precision)} · Recall ${percent(result.recall)}`,
        ]),
      ),
    );
    const examples = Object.entries(refined.records).filter(([key, entry]) => {
      const length = data.records[key].pendants;
      return (
        length >= 25 &&
        length <= 80 &&
        entry.review.cuts.some((cut) => cut.catalog === 1) &&
        entry.sequence.cuts.length > entry.review.cuts.length
      );
    });
    const example =
      examples.find(([key]) => data.records[key].okr_id === "KH0385") ||
      examples.find(([, entry]) => entry.sequence.pairs.length) ||
      examples[0];
    if (example)
      refinement.append(
        button(`Open refined example · ${title(data.records[example[0]])}`, "detail-button", () => {
          boundaryPreference = "sequence";
          openRecord(example[0], "pair");
          byId("diagram-heading").scrollIntoView({ block: "nearest" });
        }),
      );
  }
  if (!report) return;
  const names = {
    color_change: "Color-change rule",
    color: "Color expert",
    numbers: "Numeric expert",
    physical: "Physical expert",
    order: "Order and recurrence expert",
    stacked: "Stacked experts",
    joint: "Joint model",
  };
  output.append(
    element(
      "p",
      "evidence-note minor",
      `Held-out catalog comparison · ${report.test_records} records · ${number(report.coverage.test.edges)} adjacent pairs.`,
    ),
    table(
      Object.entries(report.models).map(([key, result]) => [
        names[key] + (key === report.selected ? " · selected on validation" : ""),
        `F1 ${percent(result.test.f1)} · Precision ${percent(result.test.precision)} · Recall ${percent(result.test.recall)}`,
      ]),
    ),
  );
  const candidates = Object.entries(report.records).filter(([, entry]) => entry.split === "test" && entry.cuts.length);
  const example =
    candidates.find(([key]) => data.records[key].okr_id === "KH0467") ||
    candidates.find(([, entry]) => entry.pairs.length) ||
    candidates[0];
  if (example)
    output.append(
      button(`Open held-out example · ${title(data.records[example[0]])}`, "detail-button", () => {
        boundaryPreference = "model";
        openRecord(example[0], "pair");
        byId("diagram-heading").scrollIntoView({ block: "nearest" });
      }),
    );
  for (const run of report.seriation.filter((item) => item.blocks.length)) {
    const label = `${run.alias} · ${run.colors.join(" / ")} × ${run.blocks.length}`;
    output.append(
      button(label, "detail-button", () => {
        showResearch(run.record, {
          ids: run.blocks.flatMap((block) => block.cord_ids),
          rows: [
            ["Repeating colors", run.colors.join(" → ")],
            ["Blocks", run.blocks.map((block) => `#${block.orders.join("–")}`).join(" · ")],
            ["Longest span after shuffling", number(run.control.null_max)],
          ],
          note: "An exact repeated sequence in a published Puruchuco example. The highlighted block phase is one way to display the repeating sequence.",
          source: {
            label: "Published description",
            url: "https://repositoriodigital.bnp.gob.pe/bnp/recursos/2/html/el-imperio-inka/302/",
          },
        });
        byId("details-heading").scrollIntoView({ block: "nearest" });
      }),
    );
  }
}

function renderCrosswalk() {
  const evidence = data.documentary_crosswalk;
  const output = byId("crosswalk-results");
  const mode = byId("crosswalk-view").value;
  output.replaceChildren();
  function link(label, href) {
    const anchor = element("a", "minor", label);
    anchor.href = href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    return anchor;
  }
  if (mode === "chucuito") {
    const { accounts, examples } = evidence.chucuito;
    output.append(
      element("p", "evidence-note", accounts[0].towns.map((town) => town.name).join(" → ")),
      element("p", "minor", "Four recitations list the same places in the same order with different measures."),
    );
    for (const account of accounts) {
      const section = element("details", "evidence-note");
      section.append(
        element("summary", "", account.measure),
        link("See numbered Spanish lines", account.source),
        table([
          ["Keywords", account.keywords.join(" · ")],
          ...account.towns.map((town) => [town.name, `${town.spelling} · line ${town.line}`]),
          ...examples
            .filter((row) => row.account === account.id)
            .map((row) => [
              `${row.town} · lines ${row.lines.join("–")}`,
              row.groups.map(([group, measure]) => `${group} · ${measure}`).join(" / "),
            ]),
        ]),
      );
      output.append(section);
    }
  } else if (mode === "angaraes") {
    const register = evidence.angaraes;
    output.append(
      element("p", "evidence-note", "Two recorded fields recur within settlements under named principals."),
      element("p", "minor", register.fields.join(" / ")),
      table(
        register.rows.map((row) => [
          `${row.place} · ${row.official}`,
          `${row.values.join(" / ")} · lines ${row.lines.join("–")}`,
        ]),
      ),
      link("Open the Angaraes recitation", register.source),
    );
  } else if (mode === "cases") {
    for (const item of evidence.cases) {
      const caseBlock = element("details", "evidence-note");
      caseBlock.append(
        element("summary", "", `${item.name} · ${item.subject}`),
        element("p", "minor", item.status),
        element("p", "evidence-note", item.detail),
        link("Published source", item.source),
      );
      if (item.kh)
        caseBlock.append(
          button(`Open ${item.kh}`, "detail-button", () => {
            const found = recordList.find((row) => row.okr_id === item.kh);
            openRecord(found.key, "pair");
            showCase(item.name, item.detail, item.status);
          }),
        );
      output.append(caseBlock);
    }
  } else {
    output.append(
      element("p", "evidence-note", "Exact recorded colors are compared only on neighbors with complete labels."),
      table(
        evidence.archives.map((archive) => [
          `${archive.label} · ${archive.records} records`,
          `${percent(archive.equal_edges / archive.color_edges)} same-color edges · ${percent(archive.six_cords / archive.complete_colors)} of known-color pendants in runs of six`,
        ]),
      ),
      element(
        "p",
        "minor evidence-note",
        "These are properties of the selected objects and their catalog descriptions. Interpretations require local sources.",
      ),
    );
  }
}

function renderSupplementaryEvidence() {
  initializeSegmentation();
  if (data.documentary_crosswalk) {
    byId("crosswalk-panel").hidden = false;
    byId("crosswalk-view").addEventListener("change", renderCrosswalk);
    renderCrosswalk();
  }
  if (data.archive_retrieval?.length) {
    byId("alignment-panel").hidden = false;
    const select = byId("alignment-pair");
    for (const [i, pair] of data.archive_retrieval.entries()) select.add(new Option(pair.records.join(" ↔ "), i));
    select.addEventListener("change", renderAlignment);
    renderAlignment();
  }
  if (data.closure_study) {
    byId("closure-panel").hidden = false;
    const report = data.closure_study;
    const output = byId("closure-results");
    const descriptions = {
      singleton_end: "Two final singleton groups",
      any_end_pair: "Any final pair",
      last_four: "Adjacent pair in the last four",
      near_end_top: "Near-end pair with a top cord",
      interior_boundary: "Pair at an interior group boundary",
    };
    output.append(
      button("Show the Huánuco closure", "detail-button", () => showClosure(report.reference)),
      table(
        Object.entries({ ...report.variants, ...report.followups }).map(([key, result]) => [
          descriptions[key],
          `${number(result.states.match || 0)} of ${number(result.tested_shape)} records meeting the shape rule · ${number(result.states.opening_same || 0)} openings with identical colors · ${number(result.control.null_mean)} expected after shuffling`,
        ]),
      ),
    );
    for (const match of report.variants.last_four.matches.slice(0, 6)) {
      output.append(
        button(`${match.kh} · #${match.orders[2]}–${match.orders[3]}`, "detail-button", () => showClosure(match)),
      );
    }
    for (const match of (report.followups?.interior_boundary.matches || []).filter((row) => row.paired_equality)) {
      output.append(button(`Interior repeat · ${match.kh}`, "detail-button", () => showClosure(match, true)));
    }
  }
  if (data.rank_experiment) {
    byId("ranking-panel").hidden = false;
    const report = data.rank_experiment;
    const output = byId("ranking-results");
    const labels = {
      numeric: "Numeric signal only",
      plan: "Fixed 30/40/30 blend",
      trained: "Blend fitted on training simulations",
    };
    output.append(
      element(
        "p",
        "evidence-note minor",
        `Retrieval of a simulated pattern in ${report.methods.plan.test.trials} held-out trials. Historical genre remains unlabeled.`,
      ),
      table(
        Object.entries(report.methods).map(([method, result]) => [
          labels[method],
          `First ${result.test.top_1}/${result.test.trials} · Top five ${result.test.top_5}/${result.test.trials}`,
        ]),
      ),
      element(
        "p",
        "evidence-note minor",
        `Review shortlist from ${report.eligible_records} records with an evaluable window of ${report.window_width} pendants.`,
      ),
    );
    for (const hit of report.candidates)
      output.append(
        button(`${hit.kh} · #${hit.first}–${hit.last}`, "detail-button", () => {
          showResearch(hit.record, {
            ids: hit.cord_ids,
            rows: [
              ["Group-boundary similarity", percent(hit.signals[0])],
              ["Numeric similarity", percent(hit.signals[1])],
              ["Adjacent color contrast", percent(hit.signals[2])],
              ["Recorded values", `${hit.known} / ${report.window_width}`],
              ["Placebo recipes scoring as high", `${hit.control_at_least} / ${report.alternatives}`],
            ],
            note: "The 50 variants retain the group totals and repeat the full window search within this record. Their scores are diagnostic and the historical contents remain unassigned.",
          });
          byId("details-heading").scrollIntoView({ block: "nearest" });
        }),
      );
  }
}

byId("rule").addEventListener("change", () => {
  chooseInitial();
  renderDiagram();
  renderWindows();
  renderDetails();
});
byId("provenance").textContent =
  `Open Quipu ${data.parameters.edition} · OKR ${data.parameters.okr_version} · revision ${data.parameters.revision.slice(0, 12)} · Huánuco matches describe structural compatibility.`;
byId("proposed-filter").hidden = byId("proposed-filter").disabled = !specialized;
openRecord(data.default_record, "pair");
renderGuides();
renderSupplementaryEvidence();
