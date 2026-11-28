"use strict";

const data = JSON.parse(document.getElementById('payload').textContent);
const byId = id => document.getElementById(id);
const format = new Intl.NumberFormat('en', {maximumFractionDigits: 2});
const number = value => value == null ? 'Unavailable' : format.format(value);
const percent = value => value == null ? 'Unavailable' : `${number(value * 100)}%`;
const names = {missing_group: 'Group ID unavailable', fragmented_group: 'Group ID appears in multiple runs',
  tied_order: 'Recorded order tied', order_gap_inside_group: 'Gap in recorded order',
  no_knots: 'No accepted numeric value (no knots)', omitted_knots: 'Knots omitted',
  invalid_contribution: 'Invalid knot contribution', available: 'Available',
  complete: 'Complete', partial: 'Partial', absent: 'Absent',
  not_applicable: 'No following group', illustrative: 'Illustrative', unavailable: 'Unavailable', conflict: 'Conflicting source values'};
const label = status => names[status] || status;
const title = item => [item.quipu_id, item.okr_id].filter(Boolean).join(' / ');
const range = group => group.first_order === group.last_order ? `#${group.first_order}` : `#${group.first_order}–${group.last_order}`;
const ids = new Map();
const recordList = Object.values(data.records).filter(item => item.source !== 'event-reference');
const demoOrder = new Map(data.demo_candidates.map((record, index) => [record.key, index]));
recordList.sort((a, b) => (demoOrder.get(a.key) ?? 1000) - (demoOrder.get(b.key) ?? 1000) || a.key.localeCompare(b.key));
const audit = data.pair_audit;

let record, selection, cords, children, fallbackCords;

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function button(text, className, action) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function table(rows) {
  const result = element('table', 'detail-table');
  const body = result.createTBody();
  for (const [name, value] of rows) {
    const tr = body.insertRow();
    const th = element('th', '', name);
    th.scope = 'row';
    tr.append(th, element('td', '', value));
  }
  return result;
}

function renderList() {
  const query = byId('query').value.trim().toLowerCase();
  const filter = byId('filter').value;
  const rows = recordList.filter(item => {
    const fields = [title(item), item.alias, item.provenance].filter(Boolean).join(' ').toLowerCase();
    return fields.includes(query) && (filter === 'all' || (filter === 'pair' && item.pair_count) ||
      (filter === 'full' && item.full_count) || (filter === 'missing' && item.missing_values) ||
      (filter === 'color' && item.uncertain_colors) ||
      (filter === 'empty' && !item.pendants));
  });
  byId('record-count').textContent = `${rows.length} archaeological records`;
  const output = byId('record-list');
  output.replaceChildren();
  for (const item of rows) {
    const row = button(title(item), 'record-button', () => openRecord(item.key));
    row.setAttribute('aria-current', String(record?.key === item.key));
    row.append(element('small', '', `${item.pendants} pendants · ${item.pair_count} pair matches`));
    output.append(row);
  }
  if (!rows.length) output.append(element('p', 'minor', 'No records match these filters.'));
}

function ruleWindows() {
  const rule = byId('rule').value;
  if (rule === 'mirror') return mirrorFamily()?.rows || [];
  if (rule === 'subtotal') return audit.subtotals.windows[record.key] || [];
  return rule === 'full' ? record.full_windows : record.pair_windows;
}

function mirrorFamily() {
  return audit?.families.find(family => family.record === record.key);
}

function chooseInitial() {
  const rows = ruleWindows();
  const rule = byId('rule').value;
  const preferred = byId('rule').value === 'pair' && data.demo_candidates.find(item => item.key === record.key);
  const favoredGroups = preferred ? preferred.groups :
    rule === 'subtotal' && record.key === audit.incahuasi ? [16, 17] : null;
  const candidate = favoredGroups && rows.find(row => row.groups.every((group, i) => group + 1 === favoredGroups[i]));
  const window = candidate || rows.find(row => row.status === 'match') || rows.find(row => row.status === 'incomplete') || rows[0];
  selection = window ? {window} : record.groups.length ? {group: 0} : {};
}

function openRecord(key, rule) {
  record = data.records[key];
  if (!record) return;
  if (rule) byId('rule').value = rule;
  cords = new Map(record.cords.map(cord => [cord.cord_id, cord]));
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
  for (const branch of children.values()) branch.sort((a, b) => a.recorded_order - b.recorded_order || a.cord_id.localeCompare(b.cord_id));
  const isReference = key === data.reference_record;
  byId('record-type').textContent = isReference ? 'Modern reconstruction' : 'Archaeological record';
  byId('record-title').textContent = title(record);
  byId('record-meta').textContent = [record.alias, record.provenance, record.museum].filter(Boolean).join(' · ') || 'Inventory metadata unavailable';
  byId('stats').replaceChildren(...[['Pendants', record.pendants], ['Missing values', record.missing_values],
    ['Uncertain colors', record.uncertain_colors], ['Pair matches', record.pair_count]].map(([name, value]) => {
    const stat = element('div', 'stat');
    stat.append(element('strong', '', number(value)), element('span', '', name));
    return stat;
  }));
  chooseInitial();
  renderList();
  renderDiagram();
  renderWindows();
  renderDetails();
  renderNeighbors();
  renderUnplaced();
}

function threadFill(expression) {
  const palette = data.palette;
  if (palette[expression]) return palette[expression].hex;
  const colors = expression?.match(/[A-Z0-9]+/g)?.map(code => palette[code]?.hex).filter(Boolean) || [];
  if (colors.length >= 2) return `linear-gradient(90deg, ${colors.join(', ')})`;
  return colors[0] || '#5f7464';
}

function renderDiagram() {
  const box = byId('diagram');
  const ribbon = element('div', 'ribbon');
  ids.clear();
  const states = new Map();
  const priority = ['ruled_out_incomplete', 'incomplete', 'match'];
  for (const w of ruleWindows()) {
    if (!priority.includes(w.status)) continue;
    for (const [i, group] of w.groups.entries()) {
      if (w.sums && !w.sums[i].subtotal_compatible) continue;
      if (priority.indexOf(w.status) > priority.indexOf(states.get(group))) states.set(group, w.status);
    }
  }
  for (const group of record.groups) {
    const groupNode = element('div', 'group');
    groupNode.dataset.state = states.get(group.index) || '';
    groupNode.dataset.group = group.index;
    const groupLabel = group.source_group_id == null ? '?' : `G${group.number}`;
    const heading = button(groupLabel, 'group-label', () => select({group: group.index}));
    heading.setAttribute('aria-label', `Group ${group.number}, ${range(group)}`);
    heading.title = `Group ${group.number} · ${range(group)}`;
    groupNode.append(heading);
    const line = element('div', 'cords');
    for (const id of group.cord_ids) {
      const cord = cords.get(id);
      const marker = button(null, 'cord', () => select({cord: id, group: group.index}));
      marker.title = `#${cord.recorded_order} · ${number(cord.total_value)} · ${cord.color_pattern || 'Color unavailable'}`;
      marker.setAttribute('aria-label', `Cord ${cord.recorded_order}, value ${number(cord.total_value)}, color ${cord.color_pattern || 'unavailable'}`);
      marker.dataset.cord = id;
      const cordTop = cord.okr_classification === 'T';
      const strand = element('span', `strand${cordTop ? ' top' : ''}${cord.color_status === 'complete' ? '' : ' uncertain'}`);
      strand.style.setProperty('--thread-fill', threadFill(cord.color_pattern));
      const value = cord.total_value == null ? '∅' : String(cord.total_value);
      marker.append(element('span', 'ord', cord.recorded_order), strand,
        element('span', `value${cord.total_value == null ? ' missing' : ''}`, value));
      for (const [index, child] of (children.get(id) || []).slice(0, 4).entries()) {
        const branch = element('span', `branch${cordTop ? ' up' : ''}`);
        branch.style.setProperty('--width', `${6 + index * 3}px`);
        branch.style.setProperty('--top', `${65 + index * 11}px`);
        branch.style.borderColor = threadFill(child.color_pattern).startsWith('#') ? threadFill(child.color_pattern) : '#46594d';
        marker.append(branch);
      }
      ids.set(id, marker);
      line.append(marker);
    }
    groupNode.append(line);
    ribbon.append(groupNode);
  }
  box.replaceChildren(record.groups.length ? ribbon : element('p', 'empty', 'No level-one cords are available in this record.'));
  box.scrollLeft = 0;
  paintSelection();
  scrollToSelection();
}

function paintSelection() {
  const activeGroups = selection.window?.groups || (selection.group == null ? [] : [selection.group]);
  for (const node of byId('diagram').querySelectorAll('.group')) {
    node.classList.toggle('selected', activeGroups.includes(Number(node.dataset.group)));
  }
  for (const [id, node] of ids) {
    node.setAttribute('aria-pressed', String(selection.cord === id));
    node.classList.toggle('document-match', Boolean(selection.documentRun?.cord_ids.includes(id)));
  }
  const selectedWindow = ruleWindows().indexOf(selection.window);
  for (const node of byId('matches').querySelectorAll('.window-button')) {
    node.setAttribute('aria-pressed', String(Number(node.dataset.window) === selectedWindow));
  }
}

function scrollToSelection() {
  const index = selection.group ?? selection.window?.groups[0];
  const target = ids.get(selection.cord || selection.documentRun?.cord_ids[0]) || byId('diagram').querySelector(`[data-group="${index}"]`);
  if (target) {
    const viewport = byId('diagram');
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
  return window.groups.map(index => `G${record.groups[index].number}`).join(' · ');
}

function renderWindows() {
  const rule = byId('rule').value;
  const descriptions = {
    full: 'Four consecutive multi-cord groups plus two singleton groups, with room for one intervening group. All six totals must be available.',
    pair: 'Two neighboring multi-cord groups with complete values and a combined total of at least 20. The first contributes 53.33% or 57.97% ±4 percentage points.',
    mirror: 'Compare the values cord by cord across repeated neighboring two-cord groups with distinct color sequences. Green means the sum of absolute differences is at most one.',
    subtotal: 'Among Huánuco pair matches, inspect groups whose first value equals the sum of the remaining cords within 2%.'
  };
  byId('rule-description').textContent = descriptions[rule];
  const rows = ruleWindows();
  const output = byId('matches');
  output.replaceChildren();
  const marker = rule === 'mirror' ? mirrorFamily()?.marker : null;
  const reconciliation = rule === 'mirror' ? mirrorFamily()?.reconciliation : null;
  if (marker) {
    const group = record.groups.find(g => g.cord_ids.includes(marker.cord_id));
    output.append(button(`Inspect recorded marker · #${marker.order}`, 'window-button',
      () => select({cord: marker.cord_id, group: group.index}, true)));
  }
  for (const section of reconciliation?.sections || []) {
    output.append(button(`Compare summary with details · ${section.label.toLowerCase()}`, 'window-button',
      () => select({section})));
  }
  const statusOrder = ['match', 'incomplete', 'ruled_out_incomplete', 'outside_tolerance', 'below_minimum'];
  const display = rows.map((window, index) => ({window, index})).sort((a, b) =>
    statusOrder.indexOf(a.window.status) - statusOrder.indexOf(b.window.status));
  for (const {window, index} of display) {
    const state = window.sums ? `${window.count} subtotal-compatible groups` :
      ({match: 'Match', incomplete: 'Incomplete values', ruled_out_incomplete: 'Ruled out with missing values', outside_tolerance: 'Outside tolerance', below_minimum: 'Below minimum sum'})[window.status];
    const row = button(`${windowLabel(window)} · ${state}`, 'window-button', () => select({window}, true));
    row.dataset.kind = window.status;
    row.dataset.window = index;
    row.setAttribute('aria-pressed', String(window === selection.window));
    row.append(element('small', '', window.groups.map(i => range(record.groups[i])).join(' / ')));
    output.append(row);
  }
  if (!rows.length) output.append(element('p', 'minor', 'No group sequence meets the positional requirements for this rule.'));
}

function renderDetails() {
  const output = byId('details');
  output.replaceChildren();
  if (selection.documentRun) {
    const run = selection.documentRun;
    const rows = [['Recorded orders', run.orders.join(', ')], ['Recorded values', run.values.map(number).join(', ')]];
    if (run.color) {
      rows.push(['Recorded color expression', run.color],
        ['Catalog group with these exact cords', run.recorded_group ? 'Present' : 'Unavailable as a separate group'],
        ['Recorded attachment codes', run.sides.map(s => s || 'Unavailable').join(', ')]);
      if (run.values.every(v => v != null)) {
        const maximum = Math.max(...run.values);
        const winners = run.values.map((value, i) => value === maximum ? i + 1 : null).filter(Boolean);
        rows.push(['Position of the largest value', winners.join(', ')]);
      }
    }
    output.append(table(rows), element('p', 'minor', selection.documentExplanation));
    return;
  }
  if (selection.branch) {
    const b = selection.branch;
    output.append(table([['First pendant / subsidiary', `${number(b.values[0])} / ${number(b.values[1])}`],
      ['Second pendant / subsidiary', `${number(b.values[2])} / ${number(b.values[3])}`],
      ['First pendant share', percent(b.features[0])], ['First subsidiary / pendant', percent(b.features[1])],
      ['Second subsidiary / pendant', percent(b.features[2])], ['Largest deviation from Huánuco', `${number(b.distance * 100)} pp`]]));
    for (const index of [0, 2]) {
      const id = b.cord_ids[index];
      const group = record.groups.find(g => g.cord_ids.includes(id));
      output.append(button(`Inspect pendant #${cords.get(id).recorded_order} and subsidiary`, 'detail-button',
        () => select({cord: id, group: group.index}, true)));
    }
    return;
  }
  if (selection.cord) {
    const c = cords.get(selection.cord);
    const group = record.groups[selection.group];
    output.append(table([['Cord ID', c.cord_id], ['Recorded order', c.recorded_order], ['Level', c.okr_level],
      ['Value', c.total_value == null ? label(c.value_status) : number(c.total_value)],
      ['Ascher expression', `${c.color_pattern ?? 'Unavailable'} · ${label(c.color_status)}`],
      ['Source group ID', (c.okr_level === 1 ? group?.source_group_id : c.okr_group_id) || 'Unavailable'],
      ['Parent cord', c.parent_cord_id ?? (c.okr_level === 1 ? 'Primary cord' : 'Unavailable')],
      ['Classification', c.okr_classification ?? 'Unavailable']]));
    if (c.source_measurement) {
      output.append(table([['Source length (cm)', number(c.source_measurement.length_cm)],
        ['Source attachment (cm)', number(c.source_measurement.attachment_cm)]]),
        element('p', 'minor', 'Raw source measurements. Recorded zeros are displayed as supplied.'));
    }
    const marker = mirrorFamily()?.marker;
    if (marker?.cord_id === c.cord_id) output.append(element('p', 'minor', marker.note));
    const branch = children.get(c.cord_id) || [];
    const subtotal = data.branch_similarity?.subsidiary_subtotals.examples.find(
      item => item.record === record.key && item.cord_id === c.cord_id);
    if (subtotal) {
      output.append(element('p', 'minor', `Subsidiary sum · ${subtotal.children.map(number).join(' + ')} = ${number(subtotal.parent)} (same as the pendant).`));
    }
    for (const child of branch) output.append(button(`Subsidiary #${child.recorded_order} · ${number(child.total_value)}`,
      'detail-button', () => select({cord: child.cord_id, group: selection.group})));
    const parent = cords.get(c.parent_cord_id);
    if (parent) output.append(button(`Parent #${parent.recorded_order}`, 'detail-button', () => select({cord: parent.cord_id, group: selection.group})));
    return;
  }
  if (selection.section) {
    const section = selection.section;
    output.append(table([['Section', section.label], ['Summary / observed detail',
      `${number(section.header_total)} / ${number(section.observed_total)}`],
    ...section.columns.map(c => [`Summary cord #${c.header_order}`, c.missing_orders.length
      ? `${number(c.header_value)} − ${number(c.known_subtotal)} = ${number(c.conditional_residual)} required across ${c.missing_orders.map(n => `#${n}`).join(' and ')}`
      : `${number(c.header_value)} = ${number(c.known_subtotal)} observed`])]));
    const reconciliation = mirrorFamily().reconciliation;
    if (section.columns.some(column => reconciliation.published_assumptions.some(a => column.missing_orders.includes(a.order)))) {
      output.append(element('p', 'minor', 'The Aschers hypothesized 52 for each of the two broken cords. Both catalog values remain unavailable.'));
    }
    const source = element('a', 'minor', 'Ascher and Ascher, AS156');
    source.href = reconciliation.source;
    output.append(source);
    return;
  }
  if (selection.window) {
    const w = selection.window;
    const rows = [['Groups', windowLabel(w)]];
    if (w.values) {
      rows.push(['Ordered values', w.values.map(v => `(${v.map(number).join(', ')})`).join(' / ')],
        ['Sum of per-cord differences', number(w.distance)],
        ['Color sequences', mirrorFamily().palettes.map(v => v.join(', ')).join(' / ')]);
    } else if (w.sums) {
      for (const [index, group] of w.sums.entries()) {
        rows.push([`G${record.groups[w.groups[index]].number} first cord / remainder`,
          `${number(group.head)} / ${group.components.map(number).join(' + ')} = ${number(group.remainder)}`]);
      }
      rows.push(['Raw group sums', w.totals.map(number).join(' / ')]);
    } else {
      rows.push(['Group totals', w.totals.map(number).join(' + ')],
        ['Compatible profiles', w.profiles.length ? w.profiles.join(', ') : 'None established']);
    }
    if ('first_share' in w) rows.push(['First group share', percent(w.first_share)],
      ['Color at boundary', w.boundary_color_change == null ? 'Unavailable' : w.boundary_color_change ? 'Expression changes' : 'Same expression']);
    if (w.share_bound) {
      rows.push(['Known amounts', w.groups.map(i => number(record.groups[i].observed_sum)).join(' / ')],
        ['Possible first share', `${percent(w.share_bound.minimum)}–${percent(w.share_bound.maximum)} with nonnegative missing values`]);
    }
    if ('state_total' in w) {
      rows.push(['State-shaped / local-shaped totals', `${number(w.state_total)} / ${number(w.local_total)}`]);
      for (const [profile, errors] of Object.entries(w.profile_errors || {})) {
        rows.push([`${profile} deviations`, `${number(errors[0] * 100)} pp group · ${number(errors[1] * 100)} pp balance`]);
      }
    }
    output.append(table(rows));
    for (const index of w.groups) {
      const group = record.groups[index];
      const missing = group.size - group.known_values;
      output.append(button(`G${group.number} · ${range(group)}${missing ? ` · ${missing} missing` : ''}`,
        'detail-button', () => select({group: index}, true)));
    }
    return;
  }
  if (selection.group != null) {
    const g = record.groups[selection.group];
    output.append(table([['Group and orders', `G${g.number} · ${range(g)}`], ['Source group ID', g.source_group_id ?? 'Unavailable'],
      ['Complete total', number(g.total)], ['Observed subtotal', number(g.observed_sum)],
      ['Values available', `${g.known_values} / ${g.size}`], ['Complete color expressions', `${g.complete_colors} / ${g.size}`],
      ['Recorded spacing after group', g.spacing_cm == null ? label(g.spacing_status) : `${number(g.spacing_cm)} cm${g.spacing_status === 'illustrative' ? ' · illustrative' : ''}`],
      ['Order or grouping notes', g.issues.map(label).join(', ') || 'None recorded']]));
    const missing = g.cord_ids.filter(id => cords.get(id).total_value == null);
    for (const id of missing) output.append(button(`Missing value at #${cords.get(id).recorded_order}`, 'detail-button', () => select({group: g.index, cord: id}, true)));
    return;
  }
  output.append(element('p', 'minor', 'Select a group or cord to inspect its source fields.'));
}

function renderNeighbors() {
  const output = byId('neighbors');
  const list = element('ul');
  for (const hit of record.neighbors) {
    const item = element('li');
    item.append(button(title(data.records[hit.record]), 'link-button', () => openRecord(hit.record)),
      document.createTextNode(` · cosine ${number(hit.score)}`),
      element('p', 'minor', hit.terms.map(([feature]) => feature).join(' · ')));
    list.append(item);
  }
  output.replaceChildren(record.neighbors.length ? list : element('p', 'minor', 'No feature neighbors are available.'));
}

function renderUnplaced() {
  const output = byId('unplaced');
  output.replaceChildren(element('p', 'minor', `${record.cords.length} total cords. Branch marks show up to four direct subsidiaries. Select a cord to explore its full recorded branch.`));
  for (const cord of fallbackCords) output.append(button(`Level ${cord.okr_level} · ${cord.cord_id}`, 'detail-button',
    () => select({cord: cord.cord_id})));
}

byId('query').addEventListener('input', renderList);
byId('filter').addEventListener('change', renderList);
byId('reference').addEventListener('click', () => openRecord(data.reference_record, 'full'));
if (audit) {
  byId('rule').append(new Option('Alternating color pairs', 'mirror'), new Option('Subtotal audit', 'subtotal'));
  const cases = byId('audit-cases');
  cases.hidden = false;
  cases.append(button('Pachacamac · paired values', 'record-button', () => openRecord(audit.pachacamac, 'mirror')),
    button('Incahuasi · subtotal audit', 'record-button', () => openRecord(audit.incahuasi, 'subtotal')));
}
if (data.branch_similarity) {
  byId('branches-panel').hidden = false;
  const list = byId('branch-matches');
  for (const hit of [data.branch_similarity.reference, ...data.branch_similarity.top]) {
    const title = hit.kh || 'Huánuco reference';
    list.append(button(`${title} · #${hit.orders.join('–')} · ${number(hit.distance * 100)} pp`, 'detail-button', () => {
      openRecord(hit.record, 'pair');
      const group = record.groups.find(g => g.cord_ids.includes(hit.cord_ids[0]));
      select({branch: hit, group: group.index}, true);
      byId('details-heading').scrollIntoView({block: 'nearest'});
    }));
  }
  list.append(element('p', 'minor', 'Examples of a pendant equaling the sum of its subsidiaries'));
  for (const example of data.branch_similarity.subsidiary_subtotals.examples) {
    list.append(button(`${example.kh} · #${example.order} · ${example.children.map(number).join(' + ')} = ${number(example.parent)}`,
      'detail-button', () => {
        openRecord(example.record, 'pair');
        const cord = cords.get(example.cord_id);
        const group = record.groups.find(g => g.cord_ids.includes(cord.cord_id));
        select({cord: cord.cord_id, group: group.index}, true);
        byId('details-heading').scrollIntoView({block: 'nearest'});
      }));
  }
}
if (data.documentary_patterns) {
  const evidence = data.documentary_patterns;
  const panel = byId('documentary-panel');
  const list = byId('documentary-matches');
  panel.hidden = false;
  function sourceLink(href, title) {
    const link = element('a', 'minor', title);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }
  function openRun(key, run, explanation) {
    openRecord(key, 'pair');
    select({documentRun: run, documentExplanation: explanation}, true);
    byId('details-heading').scrollIntoView({block: 'nearest'});
  }
  list.append(element('p', 'minor', 'Santa · The published Santa study proposes a connection with the Corongo census. Highlighting uses the recorded cord colors.'));
  const positions = evidence.santa.maximum_position_study.santa;
  const complete = Object.values(positions).reduce((total, count) => total + count, 0);
  list.append(element('p', 'minor', `Position four holds the unique largest value in ${positions[4]} of ${complete} complete runs with a unique maximum.`),
    sourceLink(evidence.sources.santa.reference, 'Published Santa and Corongo comparison'));
  for (const entry of evidence.santa.santa) {
    const item = element('details', 'document-record');
    item.append(element('summary', '', `${entry.kh} · ${entry.catalog_six} catalog groups of six · ${entry.color_six} same-color runs of six`));
    for (const run of entry.runs) {
      item.append(button(`#${run.orders[0]}–${run.orders.at(-1)} · ${run.color}`, 'detail-button',
        () => openRun(entry.record, run, 'The six cords have the same recorded expression. The census link is a published proposal.')));
    }
    list.append(item);
  }
  const reference = evidence.huanuco.reference;
  list.append(element('p', 'minor', 'Huánuco · Search for the ordered proportions in the extractor segment.'));
  list.append(sourceLink(evidence.sources.huanuco.reference, 'Huánuco reference model'));
  list.append(button('Open Huánuco extractors and weavers', 'detail-button', () => openRun(reference.record, reference,
    'Modern reconstruction based on the 1549 testimony.')));
  for (const hit of evidence.huanuco.matches.extractors) {
    list.append(button(`${hit.kh} · ${hit.values.join(', ')}`, 'detail-button', () => openRun(hit.record, hit,
      'Exact scaled numeric pattern. The excerpt alone provides no historical label.')));
  }
}
byId('rule').addEventListener('change', () => {
  chooseInitial();
  renderDiagram();
  renderWindows();
  renderDetails();
});
byId('provenance').textContent = `Open Quipu ${data.parameters.edition} · OKR ${data.parameters.okr_version} · revision ${data.parameters.revision.slice(0, 12)} · Huánuco matches describe structural compatibility.`;
openRecord(data.default_record, 'pair');
