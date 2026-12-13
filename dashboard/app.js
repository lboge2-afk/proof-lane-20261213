// Token Radar dashboard — field-map edition. Every figure comes from
// window.RADAR, written by main.ts from the same board as board.json.
// Cover idea: map the pre-token field (category mosaic, chain spread,
// size-vs-value scatter, printed diagnostics) around the ranked board.
const R = window.RADAR;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (v) => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
  : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M'
  : v >= 1e3 ? '$' + Math.round(v / 1e3) + 'k' : '$' + Math.round(v);
const pct = (v) => Math.round(v * 100) + '%';
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const demo = R.rows.find((r) => r.slug === 'polymarket-international') || R.rows[1];

const state = { verdict: 'ALL', watch: false, q: '', cat: '', chain: '', sort: 'rank', stake: 6000, share: 35 };
const hash = location.hash.slice(1);
const params = new URLSearchParams(hash);
if (params.get('verdict')) state.verdict = params.get('verdict');
const detailSlug = params.get('detail');

/* farm economics at any stake/share, same formula as the model */
function econ(r, stake = state.stake, share = state.share / 100) {
  const expected = r.implied * (stake / (r.tvl + stake)) * share;
  const carry = stake * 0.04 * (10 / 52);
  const net = expected - r.farm.gas - carry;
  const perHour = net / r.farm.hours;
  const verdict = perHour >= 25 && r.odds >= 0.5 && r.implied >= 5e6 && r.tvl >= 2e7 ? 'FARM'
    : perHour >= 4 && r.odds >= 0.3 ? 'THIN' : 'PASS';
  return { expected, carry, net, perHour, verdict };
}
const baseVerdict = (r) => econ(r, 6000, 0.35).verdict;

function filtered() {
  let rows = R.rows.filter((r) =>
    (state.verdict === 'ALL' || baseVerdict(r) === state.verdict) &&
    (!state.watch || r.watchlist) &&
    (!state.cat || r.category === state.cat) &&
    (!state.chain || r.chains.includes(state.chain)) &&
    (!state.q || (r.name + ' ' + r.slug + ' ' + r.category).toLowerCase().includes(state.q)));
  const key = { rank: (r) => r.rank, implied: (r) => -r.implied, odds: (r) => -r.odds,
    tvl: (r) => -r.tvl, wage: (r) => -econ(r).perHour }[state.sort];
  return rows.sort((a, b) => key(a) - key(b));
}

/* ---------- field map pieces ---------- */
function mosaic() {
  const by = new Map();
  for (const r of R.rows) {
    if (!by.has(r.category)) by.set(r.category, []);
    by.get(r.category).push(r);
  }
  const cats = [...by.entries()].map(([name, rs]) => ({ name, n: rs.length,
    med: median(rs.map((r) => r.implied)), farm: rs.filter((r) => baseVerdict(r) === 'FARM').length }))
    .sort((a, b) => b.n - a.n);
  const top = cats.slice(0, 9), rest = cats.slice(9);
  const restN = rest.reduce((s, c) => s + c.n, 0);
  const short = { 'Onchain Capital Allocator': 'Onchain Allocator', 'Yield Aggregator': 'Yield Agg.' };
  const tiles = top.map((c, i) => {
    const light = 88 - Math.min(34, c.n * 1.15);
    const span = c.n >= 15 ? 3 : 2;
    return `<div class="tile" data-cat="${esc(c.name)}" title="Filter the board to ${esc(c.name)}"
      style="grid-column:span ${span};background:hsl(${128 + i * 7},32%,${light}%)">
      <b>${esc(short[c.name] || c.name)}</b><span>${c.n} · ${money(c.med)}${span === 3 ? ' median' : ''}</span></div>`;
  }).join('') + `<div class="tile" style="grid-column:span 6;background:#e8ece5">
      <b>${rest.length} smaller shelves</b><span>${restN} ranked · ${money(median(rest.flatMap((c) => by.get(c.name).map((r) => r.implied))))} median</span></div>`;
  return `<section class="card"><h2>The field, by category <span class="note">click a tile to filter</span></h2>
    <div class="mosaic">${tiles}</div>
    <p class="small" style="margin-top:6px">Tile size = ranked count; medians are implied values.</p></section>`;
}

function chainSpread() {
  const by = new Map();
  for (const r of R.rows) for (const c of r.chains) by.set(c, (by.get(c) || 0) + 1);
  const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
  const max = top[0][1];
  const multi = R.rows.filter((r) => r.chains.length > 1).length;
  return `<section class="card"><h2>Where they live <span class="note">rows per chain</span></h2>
    ${top.map(([c, n]) => `<div class="bar-row"><span>${esc(c)}</span>
      <span class="bar"><i style="width:${Math.round(n / max * 100)}%"></i></span><b class="num">${n}</b></div>`).join('')}
    <p class="small" style="margin-top:5px">${multi} of 198 run on several chains. Gas uses each protocol's cheapest chain.</p>
    <div class="kv" style="border-top:1px solid var(--line);margin-top:6px;padding-top:6px"><span>Median TVL · odds · implied</span><b>${money(median(R.rows.map((r) => r.tvl)))} · ${pct(median(R.rows.map((r) => r.odds)))} · ${money(median(R.rows.map((r) => r.implied)))}</b></div></section>`;
}

function census(expanded = false, cover = false) {
  const c = R.counts;
  return `<section class="card"><h2>Every protocol, accounted once</h2>
    <div class="ledger">
      <div class="big"><span><b>${c.ranked}</b> ranked</span><span><b>${c.trading}</b> ${expanded ? 'trading' : 'already trading'}</span><span><b>${c.aside}</b> ${expanded ? 'aside' : 'set aside'}</span><span>= <b>${c.total}</b></span></div>
      ${R.asideByReason.map((a) => `<div class="kv"><span>${expanded ? '' : 'Aside · '}${esc(a.reason.replace(' shelf', '').replace('Liquid', 'Liq.').replace('Canonical', 'Canon.').replace('versioned relaunch', 'Versioned').replace('wrapped / staked product', 'Wrapped'))}</span><b>${a.n}</b></div>`).join('')}
      <div class="kv"><span>Watchlist covered</span><b>${c.watchCovered}/${c.watchlist}</b></div>
      <div class="kv"><span>Watchlist in top 20</span><b>${c.watchTop20}</b></div>
      ${expanded ? `<div class="kv"><span>Off-list ranked</span><b>${c.offListRanked}</b></div>
      <div class="kv"><span>Median watch rank</span><b>#${median(R.rows.filter((r) => r.watchlist).map((r) => r.rank))}</b></div>
      <div class="kv"><span>FARM (≥$25/h)</span><b>${R.farmEcon.verdictCounts.FARM}</b></div>
      <div class="kv"><span>Median implied</span><b>${money(median(R.rows.map((r) => r.implied)))}</b></div>
      <div class="kv"><span>THIN / PASS</span><b>${R.farmEcon.verdictCounts.THIN} / ${R.farmEcon.verdictCounts.PASS}</b></div>
      <div class="kv"><span>Board total</span><b>${money(R.boardTotal)}</b></div>
      <div class="kv"><span>Odds at 50%+</span><b>${R.rows.filter((r) => r.odds >= 0.5).length} of 198</b></div>
      <div class="kv"><span>Median odds</span><b>${pct(median(R.rows.map((r) => r.odds)))}</b></div>` : ''}
    </div>
    <p class="small" style="margin-top:5px">${cover ? 'Every one of the 758 lands in exactly one bucket; the biggest names outside the ranking are listed beside the scatter.' : `Trading tokens measure, never rank. Biggest kept off: ${R.offBoard.slice(0, expanded ? 3 : 2).map((o) => `${esc(o.name)} ${money(o.tvl)}`).join(' · ')}.`}</p>${cover ? `<div class="diag"><p><b>Comps</b> ${R.diag.funnel.trading} trading → ${R.diag.funnel.priced} priced → ${R.diag.funnel.clean} clean cap/TVL [0.05, 2] (${R.diag.funnel.tooLow} low, ${R.diag.funnel.tooHigh} high, ${R.diag.funnel.noCap} no cap); cap ${money(R.diag.funnel.cap)} P80, med cap/TVL ×${R.diag.funnel.medRatio.toFixed(2)}.</p></div>` : ''}</section>`;
}

function scatter(highlight) {
  const W = 540, H = highlight ? 206 : 166, L = 44, B = 24, T = 8, Rr = 8;
  const x = (v) => L + (Math.log10(v) - 6.6) / (9.5 - 6.6) * (W - L - Rr);
  const y = (v) => H - B - (Math.log10(v) - 5.2) / (7.6 - 5.2) * (H - B - T);
  const col = { FARM: '#177245', THIN: '#d97706', PASS: '#b6beb4' };
  const pts = R.rows.map((r) => {
    const hl = highlight && r.slug === highlight;
    return `<circle cx="${x(r.tvl).toFixed(1)}" cy="${y(r.implied).toFixed(1)}" r="${hl ? 5 : r.watchlist ? 3.4 : 2.6}"
      fill="${col[baseVerdict(r)]}" fill-opacity="${hl ? 1 : 0.72}" ${r.watchlist ? 'stroke="#b45309" stroke-width="1.4"' : ''}/>`;
  }).join('');
  const grid = [1e7, 1e8, 1e9].map((v) => `<line x1="${x(v)}" y1="${T}" x2="${x(v)}" y2="${H - B}" stroke="#e3eae0"/>
    <text x="${x(v)}" y="${H - 8}" text-anchor="middle">${money(v)}</text>`).join('')
    + [1e6, 1e7].map((v) => `<line x1="${L}" y1="${y(v)}" x2="${W - Rr}" y2="${y(v)}" stroke="#e3eae0"/>
    <text x="${L - 5}" y="${y(v) + 3}" text-anchor="end">${money(v)}</text>`).join('');
  const label = highlight ? R.rows.find((r) => r.slug === highlight) : R.rows[1];
  return `<section class="card"><h2>Size against priced value <span class="note">each dot a ranked protocol</span></h2>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${grid}${pts}
      <text x="${Math.min(W - 150, x(label.tvl) + 8)}" y="${y(label.implied) - 7}" style="fill:#1c2a20;font-weight:700">#${label.rank} ${esc(label.name)}</text>
      <text x="${W - Rr}" y="${H - 8}" text-anchor="end"></text></svg>
    <div class="legend"><span><i class="dot" style="background:#177245"></i>FARM ${R.farmEcon.verdictCounts.FARM}</span>
      <span><i class="dot" style="background:#d97706"></i>THIN ${R.farmEcon.verdictCounts.THIN}</span>
      <span><i class="dot" style="background:#b6beb4"></i>PASS ${R.farmEcon.verdictCounts.PASS}</span>
      <span>amber ring = house watchlist · axes log scale, TVL → implied value</span></div>
    ${highlight ? '' : `<div class="diag"><p><b>Refit</b> printed 2dp coefficients: drift med ${(R.refitCheck.medianDrift * 100).toFixed(2)}%, p90 ${(R.refitCheck.p90Drift * 100).toFixed(2)}%, max ${(R.refitCheck.maxDrift * 100).toFixed(2)}%, ${R.refitCheck.within2}/${R.refitCheck.n} rows ≤±2%, ${R.refitCheck.within5}/${R.refitCheck.n} ≤±5%. <b>Rank bands</b> from ${R.diag.boot.reps} bootstrap refits of both models: median width ${R.diag.boot.medianWidth} places, p90 ${R.diag.boot.p90Width}, top-25 rows ${R.diag.boot.top25Width}.</p></div>`}</section>`;
}

function offBoardCard() {
  const why = (o) => o.why.startsWith('trades')
    ? `${o.why.match(/\(([^)]+)\)/)[1]} trades · comp`
    : o.why;
  const rows = [...R.offBoard].sort((a, b) => b.tvl - a.tvl);
  return `<section class="card"><h2>Big names, kept off the board</h2>
    <p class="small">Wrong shape for this board: a token already trades, or the category is shelved.</p>
    ${rows.map((o) => `<div class="offrow"><span class="offname"><b>${esc(o.name)}</b> <span class="small">· ${esc(why(o))}</span></span>
      <span class="amt">${money(o.tvl)}</span></div>`).join('')}
    <p class="small" style="margin-top:6px">${R.counts.trading} trading set the price scale, ${R.counts.aside} sit on shelves — none priced as pre-token.</p></section>`;
}

function diagCard() {
  const d = R.diag, v = R.validation;
  const g = (a) => a.map((x) => `${esc(x.label)} ×${x.miss.toFixed(2)} (n=${x.n})`).join(' · ');
  return `<section class="card audit"><h2>Where the miss lives <span class="note">held out, printed</span></h2>
    <div class="diag" style="border-top:0;margin-top:0;padding-top:0">
    <p><b>Five folds:</b> ${d.folds.map((f) => '×' + f.miss.toFixed(2)).join(' · ')} — fold 2 is the hard one, no fold is hidden.</p>
    <p><b>Walk-forward:</b> train ${d.wf.train} oldest comps → test ${d.wf.test} listed from ${d.wf.from}, miss ×${d.wf.miss.toFixed(2)} (test halves ×${d.wf.firstHalf.toFixed(2)} / ×${d.wf.secondHalf.toFixed(2)}).</p>
    <p><b>By size:</b> ${g(d.bySize)}.</p>
    <p><b>By age:</b> ${g(d.byAge)}.</p>
    <p><b>By category:</b> ${g(d.byCat)} — Dexs is the weak shelf, printed not hidden.</p>
    <p><b>Watchlist:</b> ${R.counts.watchCovered}/${R.counts.watchlist} covered, ${R.counts.watchTop20} of the top 20, median rank #${R.counts.medianWatchRank}; highest are ${R.rows.filter((r) => r.watchlist).slice(0, 3).map((r) => '#' + r.rank + ' ' + esc(r.name)).join(', ')}.</p>
    <p><b>Odds vs guessing:</b> Brier ${v.odds.brier.toFixed(3)} vs ${d.odds.baseBrier.toFixed(3)} at the ${pct(d.odds.baseRate)} base rate; log-loss ${d.odds.logLoss.toFixed(3)} vs ${d.odds.baseLogLoss.toFixed(3)}; worst gap ${(d.odds.maxDecileGap * 100).toFixed(1)} pts.</p>
    </div></section>`;
}

function wageCalc(r = demo) {
  const e = econ(r);
  return `<section class="card calc"><h2>What farming pays <span class="note">try your own stake</span></h2>
    <p class="small">Worked on <b style="color:var(--ink)">#${r.rank} ${esc(r.name)}</b> — implied ${money(r.implied)}, odds ${pct(r.odds)}, ${r.farm.hours.toFixed(1)}h, gas $${Math.round(r.farm.gas)}.</p>
    <label>Stake <b id="stakeOut">$${state.stake.toLocaleString()}</b></label>
    <input type="range" id="stake" min="1000" max="25000" step="500" value="${state.stake}">
    <label>Share of supply reaching farmers <b id="shareOut">${state.share}%</b></label>
    <input type="range" id="share" min="5" max="60" step="1" value="${state.share}">
    <div class="out"><div><b id="calcTarget">$${Math.round(e.expected)}</b><span>expected drop</span></div>
      <div><b id="calcNet">$${Math.round(e.net)}</b><span>net of gas+carry</span></div>
      <div><b id="calcHour">$${Math.round(e.perHour)}/h</b><span id="calcVerdict">${e.verdict}</span></div></div>
    <p class="small" style="margin-top:7px">Board verdicts use $6,000 / 35%: median FARM row nets $${Math.round(R.farmEcon.medianFarmNetPerHour)}/h.</p></section>`;
}

function audit(expanded = false) {
  const v = R.validation, d = R.diag;
  const names = { curve: 'Size curve', age: 'Years tracked', growth: '7-day TVL growth', chains: 'Chain count', category: 'Category effect' };
  const rows = R.termTests.map((t) => {
    const hurt = Math.max(0, (t.valueMiss / v.value.medianMiss - 1) + (t.oddsBrier / v.odds.brier - 1) * 4);
    return { label: names[t.term] || t.term, hurt, kept: t.kept,
      note: `w/o ×${t.valueMiss.toFixed(2)}/${t.oddsBrier.toFixed(3)}` };
  });
  rows.push({ label: 'Decoys (3)', hurt: 0, kept: false,
    note: 'miss ' + R.placebos.map((p) => '×' + p.valueMiss.toFixed(2)).join('/') });
  const max = Math.max(...rows.map((r) => r.hurt), 0.01);
  const g = (a) => a.map((x) => `${esc(x.label)} ×${x.miss.toFixed(2)} (n=${x.n})`).join(' · ');
  const diag = expanded ? `
    <p><b>Miss:</b> folds ${d.folds.map((f) => '×' + f.miss.toFixed(2)).join(' ')}; by size ${g(d.bySize)}.</p>
    <p><b>Odds:</b> Brier ${v.odds.brier.toFixed(3)} vs ${d.odds.baseBrier.toFixed(3)}, log-loss ${d.odds.logLoss.toFixed(3)} vs ${d.odds.baseLogLoss.toFixed(3)}. <b>Refit</b> drift median ${(R.refitCheck.medianDrift * 100).toFixed(2)}%, ${R.refitCheck.within2}/${R.refitCheck.n} within ±2%.</p>` : `
    <p><b>Bands</b> P25–P75 held ${pct(R.bandHonesty.measured)} (said ${pct(R.bandHonesty.stated)}), P10–P90 ${pct(R.bandHonesty.measured90)} (said ${pct(R.bandHonesty.stated90)}); cover by size ${d.bySize.map((x) => pct(x.cover)).join('/')}. Rows show miss/Brier without each term. <b>Size alone</b> (no terms) misses ×${R.termsInOrder[0].valueMiss.toFixed(2)}, Brier ${R.termsInOrder[0].brier.toFixed(3)}, AUC ${R.termsInOrder[0].auc.toFixed(3)} — the full fit earns its terms.</p>
`;
  return `<section class="card audit"><h2>Does the model earn its keep?</h2>
    <div class="metrics">
      <div><b>×${v.value.wfMiss.toFixed(2)}</b><span>walk-forward miss</span></div>
      <div><b>×${v.value.medianMiss.toFixed(2)}</b><span>held-out miss</span></div>
      <div><b>${v.odds.brier.toFixed(3)}</b><span>odds Brier</span></div>
      <div><b>${v.odds.auc.toFixed(3)}</b><span>odds AUC</span></div>
    </div>
    ${rows.map((r) => `<div class="audit-row"><span>${esc(r.label)} <span class="small">${r.note}</span></span>
      <span class="impact"><i class="${r.kept ? '' : 'out'}" style="width:${Math.max(3, r.hurt / max * 100)}%"></i></span>
      <span class="tag ${r.kept ? 'kept' : 'out'}">${r.kept ? 'KEPT' : 'OUT'}</span></div>`).join('')}
    <div class="diag">${diag}</div></section>`;
}

/* ---------- board ---------- */
function boardCard(limit, title, posMode = false) {
  const compact = !!detailSlug; // detail card is narrower: farm columns live in the dossier
  const rows = filtered();
  const cats = [...new Set(R.rows.map((r) => r.category))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
  const chip = (v, label) => `<button class="chip ${state.verdict === v ? 'on' : ''}" data-verdict="${v}">${label}</button>`;
  const body = rows.slice(0, limit).map((r, i) => {
    const e = econ(r);
    const sel = detailSlug === r.slug;
    return `<tr class="click${sel ? ' sel' : ''}" data-open="${r.slug}"${sel ? ' aria-selected="true"' : ''}>
      <td class="l">${posMode ? `<b>${i + 1}</b><br><span class="sub2">#${r.rank}</span>` : `<b>${r.rank}</b>`}</td>
      <td class="l"><span class="name">${esc(r.name)}${r.watchlist ? ' <span class="star">★</span>' : ''}</span>
        <span class="sub2">#${r.rankLo}–#${r.rankHi} · ${esc(r.category.replace('Onchain Capital Allocator', 'Onchain Alloc.').replace('Collateral Markets', 'Collateral'))} · ${esc(r.chains[0])}</span></td>
      <td>${money(r.tvl)}</td>
      <td class="${(r.change7d ?? 0) < 0 ? 'neg' : 'pos'}">${r.change7d == null ? '—' : (r.change7d > 0 ? '+' : '') + r.change7d.toFixed(1) + '%'}</td>
      <td>${r.age == null ? 'n/d' : r.age.toFixed(1) + 'y'}</td>
      <td><span class="oddsbar"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}</td>
      <td><b>${money(r.implied)}</b><br><span class="sub2">${money(r.lo)}–${money(r.hi)}</span></td>
      ${compact ? '' : `<td>$${Math.round(e.expected)}</td><td>$${Math.round(r.farm.gas)}</td>
      <td>$${Math.round(e.carry)}</td><td>${r.farm.hours.toFixed(1)}h</td>`}
      <td><span class="badge b-${e.verdict}">${e.verdict}</span></td>
      <td class="${e.perHour < 0 ? 'neg' : ''}"><b>$${Math.round(e.perHour)}/h</b></td></tr>`;
  }).join('');
  return `<section class="card"><h2>${title} <span class="note">showing ${Math.min(limit, rows.length)} of ${rows.length} · click a row for its file</span></h2>
    <div class="controls">
      ${chip('ALL', 'All 198')}${chip('FARM', 'FARM ' + R.farmEcon.verdictCounts.FARM)}${chip('THIN', 'THIN ' + R.farmEcon.verdictCounts.THIN)}${chip('PASS', 'PASS ' + R.farmEcon.verdictCounts.PASS)}
      <button class="chip ${state.watch ? 'on' : ''}" id="watchToggle">★ Watchlist 40</button>
      <input type="search" id="q" placeholder="search name / slug" value="${esc(state.q)}">
      <select id="catSel"><option value="">all categories</option>${cats.map((c) => `<option ${state.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select id="chainSel"><option value="">all chains</option>${chains.map((c) => `<option ${state.chain === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select id="sortSel">${[['rank', 'sort: rank'], ['implied', 'sort: implied'], ['odds', 'sort: odds'], ['tvl', 'sort: TVL'], ['wage', 'sort: net $/h']]
        .map(([v, l]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="chip" id="csvBtn">CSV ↓</button><button class="chip" id="jsonBtn">JSON ↓</button>
    </div>
    <table class="board"><colgroup>${(compact ? [22, 196, 60, 48, 38, 68, 96, 56, 52]
      : [posMode ? 36 : 22, posMode ? 166 : 180, 58, 46, 38, 68, 96, 46, 32, 40, 38, 54, 52])
      .map((w) => `<col style="width:${w}px">`).join('')}</colgroup><thead><tr><th class="l">${posMode ? 'Pos·#' : '#'}</th><th class="l">Protocol</th><th>TVL</th><th>7D</th><th>Age</th>
      <th>Odds</th><th>Implied</th>${compact ? '' : '<th>Target</th><th>Gas</th><th>Carry</th><th>Hrs</th>'}<th>Call</th><th>$/h</th></tr></thead>
      <tbody>${body || `<tr><td class="l" colspan="${compact ? 9 : 13}">No rows match those filters.</td></tr>`}</tbody></table>
    <p class="small" style="margin-top:5px">${posMode ? `Pos = order shown here; # under it = board rank. Implied = launch value × odds, range P25–P75 under it. Worst net/h: ${[...R.rows].sort((a, b) => econ(a, 6000, 0.35).perHour - econ(b, 6000, 0.35).perHour).slice(0, 3).map((r) => `#${r.rank} ${esc(r.name)} $${Math.round(econ(r, 6000, 0.35).perHour)}/h`).join(' · ')}.` : compact ? 'Implied = launch value × odds, range P25–P75 under it. Target, gas and carry for the opened row are itemised in its file, left.'
      : 'Implied = launch value × odds, range P25–P75 under it. Target/carry/net follow the wage panel stake and share.'}</p></section>`;
}

/* ---------- dossier ---------- */
function dossier(r, full, compact = false) {
  const e = econ(r, 6000, 0.35);
  const d = R.derivation.slug === r.slug ? R.derivation : null;
  const readings = d ? d.readings.map((x) => Math.pow(10, x.logValue)) : null;
  return `<section class="card doss"><h2>Protocol file · #${r.rank} of 198</h2>
    <h3>${esc(r.name)}${r.watchlist ? ' <span class="star">★</span>' : ''}</h3>
    <p class="lede">${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL, ${r.age == null ? 'undated' : r.age.toFixed(1) + ' years tracked'}, no token recorded. Odds ${pct(r.odds)}, implied <b>${money(r.implied)}</b> (${money(r.lo)}–${money(r.hi)}), rank band #${r.rankLo}–#${r.rankHi}.</p>
    <div class="ledger">
      ${(!compact || full) && readings ? `<div class="kv"><span>Age readings</span><b>${readings.map(money).join('·')}</b></div>` : ''}
      <div class="kv"><span>Launch value</span><b>${money(r.value)}</b></div>
      ${full ? `<div class="kv"><span>Category effect</span><b>${r.catEffect >= 0 ? '+' : ''}${r.catEffect.toFixed(2)} log10</b></div>
      <div class="kv"><span>TVL ×0.5 / ×2</span><b>${money(r.sens.half)} / ${money(r.sens.double)}</b></div>` : ''}
      <div class="kv"><span>Farm target, $6k</span><b>$${Math.round(e.expected)}</b></div>
      <div class="kv"><span>Gas + carry</span><b>−$${Math.round(r.farm.gas + e.carry)}</b></div>
      ${compact ? `<div class="kv"><span>Net/h</span><b>$${e.perHour.toFixed(1)} ${e.verdict}</b></div>` : `<div class="kv"><span>Net/h · verdict</span><b>$${e.perHour.toFixed(1)}/h · ${e.verdict}</b></div>`}
    </div>
    <h2 style="margin-top:10px">Priced neighbours</h2>
    <table><thead><tr><th class="l">Peer</th><th>TVL</th><th>Market cap</th><th>Cap/TVL</th></tr></thead>
    <tbody>${(full ? r.nearPeers : r.nearPeers.slice(0, 3)).map((p) => `<tr><td class="l">${esc(p.name)}</td><td class="num">${money(p.tvl)}</td><td class="num">${money(p.mcap)}</td><td class="num">×${p.ratio.toFixed(2)}</td></tr>`).join('')}</tbody></table>
    ${full ? `<h2 style="margin-top:10px">The ten-week plan</h2><ol class="steps">${r.farm.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
  </section>`;
}

/* detail file, deepened: every term printed with its coefficient, so the
   printed page re-derives the row. Demo row uses the model's derivation;
   any other row reconstructs features from its snapshot figures. */
const shortLabel = (l) => l.replace('size log10 TVL-7.5', 'size').replace('size curve squared', 'curve²')
  .replace('chains capped /4', 'chains/4').replace('size spline ', 'spline')
  .replace('category launch rate', 'cat rate').replace('category rate x size', 'cat×size')
  .replace('undated flag', 'undated').replace('age capped 6y', 'age≤6y').replace('7d growth /50', '7d/50');
function featureOf(label, r, catRate) {
  const lt = Math.log10(r.tvl) - 7.5, a = r.age ?? 1.5;
  if (label === 'intercept') return 1;
  if (label.startsWith('size log10')) return lt;
  if (label === 'size curve squared') return lt * lt;
  if (label === 'log(1+age)') return Math.log1p(a);
  if (label === 'sqrt(age)') return Math.sqrt(a);
  if (label === 'undated flag') return r.age == null ? 1 : 0;
  if (label === 'age capped 6y') return Math.min(a, 6);
  if (label === '7d growth /50') return Math.max(-1, Math.min(1, (r.change7d ?? 0) / 50));
  if (label === 'chains capped /4') return Math.min(r.chains.length, 8) / 4;
  if (label.startsWith('size spline >')) return Math.max(0, lt - Number(label.slice(12)));
  if (label === 'category launch rate') return catRate;
  if (label === 'category rate x size') return catRate * lt;
  return 0;
}
const termLine = (parts) => parts.map(([l, f, w]) =>
  `${shortLabel(l)} ${f.toFixed(2)}×${w >= 0 ? '+' : ''}${w.toFixed(2)}`).join(' · ');
function detailDossier(r) {
  const e = econ(r, 6000, 0.35);
  const d = R.derivation.slug === r.slug ? R.derivation : null;
  const catRate = d ? d.catRate : (R.catRates.find(([c]) => c === r.category)?.[1] ?? 0);
  const readings = d ? d.readings.map((x) => ({ name: x.reading, parts: x.parts, cat: x.catEffect, log: x.logValue }))
    : R.valueCoef.map((vc) => {
        const parts = vc.rows.map(([l, w]) => [l, featureOf(l, r, catRate), w]);
        return { name: vc.reading, parts, cat: r.catEffect,
          log: parts.reduce((s, [, f, w]) => s + f * w, 0) + r.catEffect };
      });
  const oddsParts = d ? d.oddsParts : R.oddsCoef.map(([l, w]) => [l, featureOf(l, r, catRate), w]);
  const logit = d ? d.logit : oddsParts.reduce((s, [, f, w]) => s + f * w, 0);
  const peerMed = median(r.nearPeers.map((p) => p.ratio));
  let stakeFor25 = null;
  for (let s = 500; s <= 200000; s += 250) if (econ(r, s, 0.35).perHour >= 25) { stakeFor25 = s; break; }
  const shareFor25 = (25 * r.farm.hours + r.farm.gas + e.carry) / (r.implied * (6000 / (r.tvl + 6000)));
  return `<section class="card doss"><h2>Protocol file · #${r.rank} of 198</h2>
    <h3>${esc(r.name)}${r.watchlist ? ' <span class="star">★</span>' : ''}</h3>
    <p class="lede">${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL, ${r.age == null ? 'undated' : r.age.toFixed(1) + ' years tracked'}, ${r.change7d == null ? '7d unreported' : (r.change7d > 0 ? '+' : '') + r.change7d.toFixed(1) + '% in 7d'}, no token recorded.</p>
    <h2>Three age readings, term by term</h2>
    ${readings.map((x) => `<p class="term"><b>${esc(x.name)}</b> ${esc(termLine(x.parts))} · category ${x.cat >= 0 ? '+' : ''}${x.cat.toFixed(2)} → <b>${money(Math.pow(10, x.log))}</b></p>`).join('')}
    <h2 style="margin-top:8px">Launch odds, term by term</h2>
    <p class="term">${esc(termLine(oddsParts))} → logit <b>${logit.toFixed(2)}</b> = <b>${pct(r.odds)}</b> odds${d ? ` (peer base rate ${pct(d.baseRate)}, category rate ${catRate >= 0 ? '+' : ''}${catRate.toFixed(2)})` : ''}.</p>
    <div class="ledger" style="margin-top:7px">
      <div class="kv"><span>Mean launch value</span><b>${money(r.value)}</b></div>
      <div class="kv"><span>× odds ${pct(r.odds)} = implied</span><b>${money(r.implied)}</b></div>
      <div class="kv"><span>Band P25–P75</span><b>${money(r.lo)}–${money(r.hi)}</b></div>
      <div class="kv"><span>Band P10–P90</span><b>${money(r.lo90)}–${money(r.hi90)}</b></div>
      <div class="kv"><span>Rank band, 120 refits</span><b>#${r.rankLo}–#${r.rankHi}</b></div>
      <div class="kv"><span>Category effect</span><b>${r.catEffect >= 0 ? '+' : ''}${r.catEffect.toFixed(2)} log10</b></div>
      <div class="kv"><span>TVL halved / doubled</span><b>${money(r.sens.half)} / ${money(r.sens.double)}</b></div>
      <div class="kv"><span>Implied per TVL dollar</span><b>×${(r.implied / r.tvl).toFixed(3)}</b></div>
    </div>
    <p class="small" style="margin-top:4px">Bands are held-out residual quantiles; measured cover ${pct(R.bandHonesty.measured)} on the P25–P75 band, ${pct(R.bandHonesty.measured90)} on P10–P90.</p>
    <h2 style="margin-top:9px">Farming it: $6,000 over ten weeks</h2>
    <div class="ledger">
      <div class="kv"><span>Expected drop, 35% share</span><b>$${Math.round(e.expected)}</b></div>
      <div class="kv"><span>Gas, six tx on ${esc(r.farm.chain)}</span><b>−$${Math.round(r.farm.gas)}</b></div>
      <div class="kv"><span>Carry, 4% hurdle</span><b>−$${Math.round(e.carry)}</b></div>
      <div class="kv"><span>Net</span><b>$${Math.round(e.net)}</b></div>
      <div class="kv"><span>Time</span><b>${r.farm.hours.toFixed(1)} hours</b></div>
      <div class="kv"><span>Net per hour · call</span><b>$${e.perHour.toFixed(1)}/h · ${e.verdict}</b></div>
    </div>
    <p class="small" style="margin-top:4px">The $25/h line at this share needs ${stakeFor25 ? 'about $' + stakeFor25.toLocaleString() + ' staked' : 'more than $200k staked'}; at $6,000 it needs a ${(shareFor25 * 100).toFixed(0)}% farmer share. FARM also gates on odds ≥50%, implied ≥$5M, TVL ≥$20M.</p>
    <h2 style="margin-top:9px">Priced neighbours</h2>
    <table><thead><tr><th class="l">Peer</th><th>TVL</th><th>Market cap</th><th>Cap/TVL</th></tr></thead>
    <tbody>${r.nearPeers.map((p) => `<tr><td class="l">${esc(p.name)}</td><td class="num">${money(p.tvl)}</td><td class="num">${money(p.mcap)}</td><td class="num">×${p.ratio.toFixed(2)}</td></tr>`).join('')}</tbody></table>
    <p class="small" style="margin-top:4px">Nearest priced peers by size${r.nearPeers.length ? '' : ''}; their median cap/TVL is ×${peerMed.toFixed(2)} against this row's implied ×${(r.implied / r.tvl).toFixed(2)} — odds, not size, do the discounting.</p>
  </section>`;
}
function planCard(r) {
  return `<section class="card"><h2>The ten-week plan <span class="note">#${r.rank} ${esc(r.name)} · ${r.farm.hours.toFixed(1)}h in all</span></h2>
    <ol class="steps">${r.farm.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>`;
}
function sensCard(r) {
  const shares = [10, 20, 35, 50], stakes = [3000, 6000, 12000, 25000];
  return `<section class="card"><h2>If stake or share moves <span class="note">net $/h</span></h2>
    <table><thead><tr><th class="l">Share \\ stake</th>${stakes.map((s) => `<th>$${s / 1000}k</th>`).join('')}</tr></thead>
    <tbody>${shares.map((sh) => `<tr><td class="l">${sh}%${sh === 35 ? ' (plan)' : ''}</td>${stakes.map((s) => {
      const v = econ(r, s, sh / 100).perHour;
      return `<td class="num${v < 0 ? ' neg' : ''}">${sh === 35 && s === 6000 ? '<b>' : ''}$${Math.round(v)}/h${sh === 35 && s === 6000 ? '</b>' : ''}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>
    <p class="small" style="margin-top:5px">Same row, same formula; gas and carry charged in every cell. Bold cell is the board's $6,000 / 35% plan.</p>
    <p class="small" style="margin-top:4px;border-top:1px solid var(--line);padding-top:4px">Share needed for $25/h: ${stakes.map((s) => `$${s / 1000}k ${Math.round((25 * r.farm.hours + r.farm.gas + s * 0.04 * (10 / 52)) / (r.implied * (s / (r.tvl + s))) * 100)}%`).join(' · ')}.</p></section>`;
}

function catRatesCard(r) {
  const top = R.catRates.slice(0, 5);
  const max = top[0][1];
  return `<section class="card"><h2>Category launch rates <span class="note">fitted, shrunk</span></h2>
    ${top.map(([c, v]) => `<div class="bar-row" style="grid-template-columns:104px 1fr 44px"><span>${esc(c)}</span>
      <span class="bar"><i style="width:${Math.round(v / max * 100)}%"></i></span><b class="num">+${v.toFixed(2)}</b></div>`).join('')}
    ${r ? `<p class="small" style="margin-top:5px">Logit shift by category, shrunk toward the peer base. This row's ${esc(r.category)} rate is ${(R.catRates.find(([c]) => c === r.category)?.[1] ?? 0) >= 0 ? '+' : ''}${(R.catRates.find(([c]) => c === r.category)?.[1] ?? 0).toFixed(2)}.</p>` : ''}
</section>`;
}

function calibration() {
  const dec = R.validation.deciles;
  return `<section class="card"><h2>Stated vs happened <span class="note">614 peers, held out</span></h2>
    ${dec.map((d) => `<div class="bar-row" style="grid-template-columns:54px 1fr 86px;white-space:nowrap">
      <span>${pct(d.stated)} said</span><span class="bar"><i style="width:${Math.round(d.realised * 100)}%"></i></span>
      <b class="num">${pct(d.realised)} · n=${d.n}</b></div>`).join('')}
    <p class="small" style="margin-top:5px">Mean gap ${(R.bandHonesty.oddsMae * 100).toFixed(1)} pts, worst ${(R.diag.odds.maxDecileGap * 100).toFixed(1)} pts. Brier ${R.validation.odds.brier.toFixed(3)} vs ${R.diag.odds.baseBrier.toFixed(3)} vs base rate; log-loss ${R.diag.odds.logLoss.toFixed(3)} vs ${R.diag.odds.baseLogLoss.toFixed(3)}.</p></section>`;
}

function payByVerdict(extra = '') {
  const dist = R.farmEcon.distribution;
  return `<section class="card"><h2>Pay by verdict <span class="note">net $/h at $6,000</span></h2>
    <table><thead><tr><th class="l">Verdict</th><th>Rows</th><th>P25</th><th>Median</th><th>P75</th></tr></thead>
    <tbody>${['FARM', 'THIN', 'PASS'].map((v) => `<tr><td class="l"><span class="badge b-${v}">${v}</span></td>
      <td class="num">${dist[v].n}</td><td class="num">$${Math.round(dist[v].p25)}</td>
      <td class="num"><b>$${Math.round(dist[v].median)}</b></td><td class="num">$${Math.round(dist[v].p75)}</td></tr>`).join('')}</tbody></table>
    <p class="small" style="margin-top:5px">FARM clears $25/h plus odds/size gates; PASS loses money once carry is charged.${extra ? ' Median FARM row nets $128/h at the $6,000 plan.' : ''}</p>${extra}</section>`;
}

function farmCounted() {
  const farm = R.rows.filter((r) => baseVerdict(r) === 'FARM');
  const watch = farm.filter((r) => r.watchlist).length;
  const best = [...farm].sort((a, b) => econ(b, 6000, 0.35).perHour - econ(a, 6000, 0.35).perHour)[0];
  return `<p class="small" style="margin-top:5px;border-top:1px solid var(--line);padding-top:5px">The ${farm.length} FARM rows counted: ${watch} are watchlist ★, median implied ${money(median(farm.map((r) => r.implied)))}, median odds ${pct(median(farm.map((r) => r.odds)))}; best net/h is #${best.rank} at $${Math.round(econ(best, 6000, 0.35).perHour)}/h.</p>`;
}

function header(view) {
  return `<header><h1>Token <span>Radar</span></h1>
    <p class="sub">Pre-token protocols priced as if they launched today — and what farming each one pays.</p>
    <p class="meta"><b>${view}</b> · snapshot ${R.asOf} · DefiLlama, frozen<br>
    ${R.counts.total} examined · board ${money(R.boardTotal)} · watchlist ${R.counts.watchCovered}/${R.counts.watchlist} · checksum ${R.checksum}</p></header>`;
}
const footer = `<footer><span>Token Radar · implied value is this dashboard's own estimate, not a promise · source: ${esc(R.source)}</span>
  <span>clean comps cap/TVL in [0.05, 2], n=${R.comps}, cap ${money(R.cap)}</span></footer>`;

function render() {
  const page = $('#page');
  if (detailSlug) {
    const r = R.rows.find((x) => x.slug === detailSlug) || demo;
    page.innerHTML = header('Protocol file') + `<main class="grid detail">
      <div class="col">${detailDossier(r)}</div>
      <div class="col">${boardCard(8, 'The ranking this row sits in')}<div class="split">${scatter(r.slug)}${sensCard(r)}</div>${planCard(r)}</div>
      <div class="col">${calibration()}${wageCalc(r)}${catRatesCard(r)}${payByVerdict()}</div></main>` + footer;
  } else if (state.verdict !== 'ALL' || params.get('view') === 'filtered') {
    page.innerHTML = header('Filtered board') + `<main class="grid cover filtered">
      <div class="col">${mosaic()}${chainSpread()}${census(true)}</div>
      <div class="col">${boardCard(19, state.verdict + ' rows only', true)}</div>
      <div class="col">${dossier(demo, false, true)}${payByVerdict(farmCounted())}${audit(true)}</div></main>` + footer;
  } else {
    page.innerHTML = header('Ranked board') + `<main class="grid cover">
      <div class="col">${mosaic()}${chainSpread()}</div>
      <div class="col">${boardCard(11, 'Every pre-token protocol, priced')}</div>
      <div class="col">${diagCard()}${wageCalc()}</div>
      ${census(false, true)}<div class="split">${scatter()}${offBoardCard()}</div>${audit()}</main>` + footer;
  }
  wire();
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

function wire() {
  document.querySelectorAll('[data-verdict]').forEach((b) => b.onclick = () => {
    state.verdict = b.dataset.verdict;
    history.replaceState(null, '', state.verdict === 'ALL' ? location.pathname : '#verdict=' + state.verdict);
    render();
  });
  document.querySelectorAll('[data-open]').forEach((el) => el.onclick = () => {
    location.hash = 'detail=' + el.dataset.open; location.reload();
  });
  document.querySelectorAll('.tile[data-cat]').forEach((el) => el.onclick = () => {
    state.cat = state.cat === el.dataset.cat ? '' : el.dataset.cat; render();
  });
  const q = $('#q'); if (q) q.oninput = () => { state.q = q.value.toLowerCase(); const pos = q.selectionStart; render();
    const nq = $('#q'); nq.focus(); nq.setSelectionRange(pos, pos); };
  const cat = $('#catSel'); if (cat) cat.onchange = () => { state.cat = cat.value; render(); };
  const chain = $('#chainSel'); if (chain) chain.onchange = () => { state.chain = chain.value; render(); };
  const sort = $('#sortSel'); if (sort) sort.onchange = () => { state.sort = sort.value; render(); };
  const watch = $('#watchToggle'); if (watch) watch.onclick = () => { state.watch = !state.watch; render(); };
  const csv = $('#csvBtn'); if (csv) csv.onclick = () => download('token-radar.csv',
    'rank,name,category,tvl,odds,implied,verdict,net_per_hour\n' + filtered().map((r) =>
      [r.rank, '"' + r.name + '"', '"' + r.category + '"', r.tvl, r.odds.toFixed(3), r.implied, baseVerdict(r),
       econ(r).perHour.toFixed(1)].join(',')).join('\n'), 'text/csv');
  const json = $('#jsonBtn'); if (json) json.onclick = () => download('token-radar.json',
    JSON.stringify(filtered().map((r) => ({ rank: r.rank, slug: r.slug, implied: r.implied,
      odds: r.odds, verdict: baseVerdict(r) })), null, 1), 'application/json');
  const stake = $('#stake'), share = $('#share');
  const calcRow = detailSlug ? (R.rows.find((x) => x.slug === detailSlug) || demo) : demo;
  const updateCalc = () => {
    if (!stake) return;
    state.stake = Number(stake.value); state.share = Number(share.value);
    const e = econ(calcRow);
    $('#stakeOut').textContent = '$' + state.stake.toLocaleString();
    $('#shareOut').textContent = state.share + '%';
    $('#calcTarget').textContent = '$' + Math.round(e.expected);
    $('#calcNet').textContent = '$' + Math.round(e.net);
    $('#calcHour').textContent = '$' + Math.round(e.perHour) + '/h';
    $('#calcVerdict').textContent = e.verdict;
  };
  if (stake) { stake.oninput = updateCalc; share.oninput = updateCalc; }
}
render();
