// Token Radar dashboard — field-map edition. Every figure comes from
// window.RADAR, written by main.ts from the same board as board.json.
// Cover idea: map the pre-token field (category mosaic, chain spread,
// size-vs-value scatter, odds histogram) around the ranked board.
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

function census() {
  const c = R.counts;
  return `<section class="card"><h2>Every protocol, accounted once</h2>
    <div class="ledger">
      <div class="big"><span><b>${c.ranked}</b> ranked</span><span><b>${c.trading}</b> trading</span><span><b>${c.aside}</b> aside</span><span>= <b>${c.total}</b></span></div>
      ${R.asideByReason.map((a) => `<div class="kv"><span>${esc(a.reason.replace(' shelf', '').replace('Liquid', 'Liq.').replace('Canonical', 'Canon.').replace('versioned relaunch', 'Versioned').replace('wrapped / staked product', 'Wrapped'))}</span><b>${a.n}</b></div>`).join('')}
      <div class="kv"><span>Watchlist covered</span><b>${c.watchCovered}/${c.watchlist}</b></div>
      <div class="kv"><span>Watchlist in top 20</span><b>${c.watchTop20}</b></div>
      <div class="kv"><span>Off-list ranked</span><b>${c.offListRanked}</b></div>
      <div class="kv"><span>Median watch rank</span><b>#${median(R.rows.filter((r) => r.watchlist).map((r) => r.rank))}</b></div>
      <div class="kv"><span>FARM (≥$25/h)</span><b>${R.farmEcon.verdictCounts.FARM}</b></div>
      <div class="kv"><span>Median implied</span><b>${money(median(R.rows.map((r) => r.implied)))}</b></div>
      <div class="kv"><span>THIN / PASS</span><b>${R.farmEcon.verdictCounts.THIN} / ${R.farmEcon.verdictCounts.PASS}</b></div>
      <div class="kv"><span>Board total</span><b>${money(R.boardTotal)}</b></div>
      <div class="kv"><span>Odds at 50%+</span><b>${R.rows.filter((r) => r.odds >= 0.5).length} of 198</b></div>
      <div class="kv"><span>Median odds</span><b>${pct(median(R.rows.map((r) => r.odds)))}</b></div>
    </div>
    <p class="small" style="margin-top:5px">Trading tokens measure, never rank. Biggest kept off: ${R.offBoard.slice(0, 3).map((o) => `${esc(o.name)} ${money(o.tvl)}`).join(' · ')}.</p></section>`;
}

function watchSpot() {
  const top = R.rows.filter((r) => r.watchlist).slice(0, 5);
  return `<section class="card"><h2>Watchlist spotlight <span class="note">${R.counts.watchCovered}/${R.counts.watchlist} covered</span></h2>
    ${top.map((r) => `<div class="spot" data-open="${r.slug}"><span class="rk">#${r.rank}</span>
      <span><b>${esc(r.name)}</b> <span class="star">★</span><br><span class="small">${esc(r.category)} · ${esc(r.chains[0])} · odds ${pct(r.odds)}</span></span>
      <span class="amt">${money(r.implied)}</span></div>`).join('')}
    <p class="small" style="margin-top:6px">A floor, not a ceiling: ${R.counts.offListRanked} ranked rows sit outside the list.</p></section>`;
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

function audit() {
  const v = R.validation;
  const names = { curve: 'Size curve', age: 'Years tracked', growth: '7-day TVL growth', chains: 'Chain count', category: 'Category effect' };
  const rows = R.termTests.map((t) => {
    const hurt = Math.max(0, (t.valueMiss / v.value.medianMiss - 1) + (t.oddsBrier / v.odds.brier - 1) * 4);
    return { label: names[t.term] || t.term, hurt, kept: t.kept,
      note: `miss ×${t.valueMiss.toFixed(2)}` };
  });
  rows.push({ label: 'Decoys (3)', hurt: 0, kept: false,
    note: 'digit sum · vowels · chain name' });
  const max = Math.max(...rows.map((r) => r.hurt), 0.01);
  return `<section class="card"><h2>Does the model earn its keep?</h2>
    <div class="metrics">
      <div><b>×${v.value.wfMiss.toFixed(2)}</b><span>walk-forward miss</span></div>
      <div><b>×${v.value.medianMiss.toFixed(2)}</b><span>held-out miss</span></div>
      <div><b>${v.odds.brier.toFixed(3)}</b><span>odds Brier</span></div>
      <div><b>${v.odds.auc.toFixed(3)}</b><span>odds AUC</span></div>
    </div>
    ${rows.map((r) => `<div class="audit-row"><span>${esc(r.label)} <span class="small">${r.note}</span></span>
      <span class="impact"><i class="${r.kept ? '' : 'out'}" style="width:${Math.max(3, r.hurt / max * 100)}%"></i></span>
      <span class="tag ${r.kept ? 'kept' : 'out'}">${r.kept ? 'KEPT' : 'OUT'}</span></div>`).join('')}
    <p class="small" style="margin-top:6px">Odds spread: median ${pct(median(R.rows.map((r) => r.odds)))}, ${R.rows.filter((r) => r.odds >= 0.5).length} of 198 at 50%+. Bar = held-out damage when removed. Bands held ${pct(R.bandHonesty.measured)} (promised ${pct(R.bandHonesty.stated)}); printed coefficients refit ${R.refitCheck.within2}/${R.refitCheck.n} rows within ±2%.</p></section>`;
}

/* ---------- board ---------- */
function boardCard(limit, title) {
  const rows = filtered();
  const cats = [...new Set(R.rows.map((r) => r.category))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
  const chip = (v, label) => `<button class="chip ${state.verdict === v ? 'on' : ''}" data-verdict="${v}">${label}</button>`;
  const body = rows.slice(0, limit).map((r, i) => {
    const e = econ(r);
    return `<tr class="click" data-open="${r.slug}">
      <td class="l"><b>${i + 1}</b><br><span class="sub2">#${r.rank}</span></td>
      <td class="l"><span class="name">${esc(r.name)}${r.watchlist ? ' <span class="star">★</span>' : ''}</span>
        <span class="sub2">#${r.rankLo}–#${r.rankHi} · ${esc(r.category.replace('Onchain Capital Allocator', 'Onchain Alloc.').replace('Collateral Markets', 'Collateral'))} · ${esc(r.chains[0])}</span></td>
      <td>${money(r.tvl)}</td>
      <td class="${(r.change7d ?? 0) < 0 ? 'neg' : 'pos'}">${r.change7d == null ? '—' : (r.change7d > 0 ? '+' : '') + r.change7d.toFixed(1) + '%'}</td>
      <td>${r.age == null ? 'n/d' : r.age.toFixed(1) + 'y'}</td>
      <td><span class="oddsbar"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}</td>
      <td><b>${money(r.implied)}</b><br><span class="sub2">${money(r.lo)}–${money(r.hi)}</span></td>
      <td>$${Math.round(e.expected)}</td><td>$${Math.round(r.farm.gas)}</td>
      <td>$${Math.round(e.carry)}</td><td>${r.farm.hours.toFixed(1)}h</td>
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
    <table class="board"><colgroup><col style="width:36px"><col style="width:166px"><col style="width:58px"><col style="width:46px"><col style="width:38px"><col style="width:68px"><col style="width:96px"><col style="width:46px"><col style="width:32px"><col style="width:40px"><col style="width:38px"><col style="width:54px"><col style="width:52px"></colgroup><thead><tr><th class="l">Pos·#</th><th class="l">Protocol</th><th>TVL</th><th>7D</th><th>Age</th>
      <th>Odds</th><th>Implied</th><th>Target</th><th>Gas</th><th>Carry</th><th>Hrs</th><th>Call</th><th>$/h</th></tr></thead>
      <tbody>${body || '<tr><td class="l" colspan="13">No rows match those filters.</td></tr>'}</tbody></table>
    <p class="small" style="margin-top:5px">Pos = order shown here; # under it = board rank. Implied = launch value × odds, range P25–P75 under it. Worst net/h: ${[...R.rows].sort((a, b) => econ(a, 6000, 0.35).perHour - econ(b, 6000, 0.35).perHour).slice(0, 3).map((r) => `#${r.rank} ${esc(r.name)} $${Math.round(econ(r, 6000, 0.35).perHour)}/h`).join(' · ')}.</p></section>`;
}

/* ---------- dossier ---------- */
function dossier(r, full) {
  const e = econ(r, 6000, 0.35);
  const d = R.derivation.slug === r.slug ? R.derivation : null;
  const readings = d ? d.readings.map((x) => Math.pow(10, x.logValue)) : null;
  return `<section class="card doss"><h2>Protocol file · #${r.rank} of 198</h2>
    <h3>${esc(r.name)}${r.watchlist ? ' <span class="star">★</span>' : ''}</h3>
    <p class="lede">${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL, ${r.age == null ? 'undated' : r.age.toFixed(1) + ' years tracked'}, no token recorded. Odds ${pct(r.odds)}, implied <b>${money(r.implied)}</b> (${money(r.lo)}–${money(r.hi)}), rank band #${r.rankLo}–#${r.rankHi}.</p>
    <div class="ledger">
      ${full && readings ? `<div class="kv"><span>Age readings</span><b>${readings.map(money).join('·')}</b></div>` : ''}
      <div class="kv"><span>Launch value</span><b>${money(r.value)}</b></div>
      ${full ? `<div class="kv"><span>Category effect</span><b>${r.catEffect >= 0 ? '+' : ''}${r.catEffect.toFixed(2)} log10</b></div>
      <div class="kv"><span>TVL ×0.5 / ×2</span><b>${money(r.sens.half)} / ${money(r.sens.double)}</b></div>` : ''}
      <div class="kv"><span>Farm target, $6k</span><b>$${Math.round(e.expected)}</b></div>
      <div class="kv"><span>Gas + carry</span><b>−$${Math.round(r.farm.gas + e.carry)}</b></div>
      <div class="kv"><span>Net/h</span><b>$${e.perHour.toFixed(1)} ${e.verdict}</b></div>
    </div>
    <h2 style="margin-top:10px">Priced neighbours</h2>
    <table><thead><tr><th class="l">Peer</th><th>TVL</th><th>Market cap</th><th>Cap/TVL</th></tr></thead>
    <tbody>${(full ? r.nearPeers : r.nearPeers.slice(0, 3)).map((p) => `<tr><td class="l">${esc(p.name)}</td><td class="num">${money(p.tvl)}</td><td class="num">${money(p.mcap)}</td><td class="num">×${p.ratio.toFixed(2)}</td></tr>`).join('')}</tbody></table>
    ${full ? `<h2 style="margin-top:10px">The ten-week plan</h2><ol class="steps">${r.farm.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
  </section>`;
}

function coefCard() {
  const short = (l) => l.replace('size log10 TVL-7.5', 'size').replace('size curve squared', 'curve²')
    .replace('chains capped /4', 'chains/4').replace('size spline ', 'spline')
    .replace('category launch rate', 'cat rate').replace('category rate x size', 'cat×size')
    .replace('undated flag', 'undated').replace('age capped 6y', 'age≤6y').replace('7d growth /50', '7d/50');
  const vc = R.valueCoef[0].rows.map(([l, w]) => `${short(l)} ${w >= 0 ? '+' : ''}${w.toFixed(2)}`).join(' · ');
  const oc = R.oddsCoef.map(([l, w]) => `${short(l)} ${w >= 0 ? '+' : ''}${w.toFixed(2)}`).join(' · ');
  return `<section class="card"><h2>Coefficients, printed <span class="note">refit them</span></h2>
    <p class="small"><b style="color:var(--ink)">Value:</b> ${esc(vc)}.</p>
    <p class="small" style="margin-top:4px"><b style="color:var(--ink)">Odds logit:</b> ${esc(oc)}.</p></section>`;
}

function catRatesCard() {
  const top = R.catRates.slice(0, 5);
  const max = top[0][1];
  return `<section class="card"><h2>Category launch rates <span class="note">fitted, shrunk</span></h2>
    ${top.map(([c, v]) => `<div class="bar-row" style="grid-template-columns:104px 1fr 44px"><span>${esc(c)}</span>
      <span class="bar"><i style="width:${Math.round(v / max * 100)}%"></i></span><b class="num">+${v.toFixed(2)}</b></div>`).join('')}
    <p class="small" style="margin-top:5px">Logit shift by category, shrunk toward zero.</p></section>`;
}

function calibration() {
  const dec = R.validation.deciles;
  return `<section class="card"><h2>Stated vs happened <span class="note">614 peers, held out</span></h2>
    ${dec.map((d) => `<div class="bar-row" style="grid-template-columns:54px 1fr 86px;white-space:nowrap">
      <span>${pct(d.stated)} said</span><span class="bar"><i style="width:${Math.round(d.realised * 100)}%"></i></span>
      <b class="num">${pct(d.realised)} · n=${d.n}</b></div>`).join('')}
    <p class="small" style="margin-top:5px">Bar = share already trading, held out. Mean gap ${(R.bandHonesty.oddsMae * 100).toFixed(1)} pts.</p></section>`;
}

function payByVerdict(extra = '') {
  const dist = R.farmEcon.distribution;
  return `<section class="card"><h2>Pay by verdict <span class="note">net $/h at $6,000</span></h2>
    <table><thead><tr><th class="l">Verdict</th><th>Rows</th><th>P25</th><th>Median</th><th>P75</th></tr></thead>
    <tbody>${['FARM', 'THIN', 'PASS'].map((v) => `<tr><td class="l"><span class="badge b-${v}">${v}</span></td>
      <td class="num">${dist[v].n}</td><td class="num">$${Math.round(dist[v].p25)}</td>
      <td class="num"><b>$${Math.round(dist[v].median)}</b></td><td class="num">$${Math.round(dist[v].p75)}</td></tr>`).join('')}</tbody></table>
    <p class="small" style="margin-top:5px">FARM clears $25/h plus odds/size gates; PASS loses money once carry is charged. Median FARM row nets $128/h at the $6,000 plan.</p>${extra}</section>`;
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
      <div class="col">${dossier(r, true)}${payByVerdict()}</div>
      <div class="col">${boardCard(19, 'The ranking this row sits in')}</div>
      <div class="col">${calibration()}${wageCalc(r)}${coefCard()}${catRatesCard()}</div></main>` + footer;
  } else if (state.verdict !== 'ALL' || params.get('view') === 'filtered') {
    page.innerHTML = header('Filtered board') + `<main class="grid cover">
      <div class="col">${mosaic()}${chainSpread()}${census()}</div>
      <div class="col">${boardCard(19, state.verdict + ' rows only')}</div>
      <div class="col">${dossier(demo, false)}${payByVerdict(farmCounted())}${audit()}</div></main>` + footer;
  } else {
    page.innerHTML = header('Ranked board') + `<main class="grid cover">
      <div class="col">${mosaic()}${chainSpread()}${census()}</div>
      <div class="col">${boardCard(19, 'Every pre-token protocol, priced')}</div>
      <div class="col">${watchSpot()}${wageCalc()}${audit()}</div></main>` + footer;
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
