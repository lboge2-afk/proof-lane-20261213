// Token Radar dashboard. All figures come from window.RADAR, written by
// main.ts from the same board as board.json. Layout: census rail on the
// left, the ranking in the middle, model evidence on the right.
const R = window.RADAR;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (v) => Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(1)}M`
  : Math.abs(v) >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`;
const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const sgn = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
let sortKey = 'rank', query = '', catFilter = 'all', verdictFilter = 'all';
let chainFilter = 'all', posFilter = 'all', stake = 6000;
const params = new URLSearchParams(location.search);
let view = params.get('view') || 'board';
let detailSlug = params.get('slug') || 'polymarket-international';
if (view === 'filtered') verdictFilter = 'FARM';
const farmOf = (r) => { const k = stake / r.farm.position, expected = r.farm.expected * k,
  carry = r.farm.carry * k, net = expected - r.farm.gas - carry;
  return { expected, gas: r.farm.gas, carry, hours: r.farm.hours, net, perHour: net / r.farm.hours }; };
const demo = () => R.rows.find((r) => r.slug === detailSlug) || R.rows[1];
const kv = (lab, val) => `<div class="kv"><span>${lab}</span><b>${val}</b></div>`;

function titleCard(viewName) {
  const c = R.counts;
  return `<section class="card title"><div class="kicker">${viewName} · snapshot ${R.asOf}</div>
    <h1>Token Radar</h1>
    <p>Pre-token protocols priced as if they launched today, and what ten
    weeks of farming each would pay.</p>
    <div class="meta">${c.total} examined · board ${money(R.boardTotal)} · watchlist ${c.watchCovered}/${c.watchlist}<br>
    checksum ${R.checksum} · implied = launch value × odds</div></section>`;
}
function censusCard() {
  const c = R.counts, a = R.accounting, T = c.total;
  const seg = (n, cls) => `<div class="${cls}" style="width:${(n / T * 100).toFixed(2)}%"></div>`;
  const row = (lab, n) => `<div class="crow"><span>${lab}</span><b>${n}</b></div>`;
  return `<section class="card"><h3>Where all ${T} went</h3>
    <div class="bigline"><b>${c.ranked}</b> ranked · <b>${c.trading}</b> trading · <b>${c.aside}</b> aside</div>
    <div class="stack">${seg(c.ranked, 's-rank')}${seg(c.trading, 's-trade')}${seg(c.aside, 's-aside')}</div>
    <div class="cgrid">${row('Ranked · watchlist ★', a.rankedWatch)}
    ${row('Ranked · below floor', a.rankedOffList)}
    ${row('Ranked · tracked <1y', a.rankedEarly)}
    ${row('Trading · price comp', a.tradingComps)}
    ${row('Trading · no usable cap', a.tradingNoCap)}
    ${row('Trading · cap/TVL off-range', a.tradingOffRatio)}
    ${a.aside.map((x) => row(`Set aside — ${esc(x.reason.replace(' shelf', ''))}`, x.n)).join('')}</div>
</section>`;
}
function offBoardCard() {
  const off = R.offBoard.slice(0, 5).map((o) =>
    `<div class="crow"><span><b>${esc(o.name)}</b> ${money(o.tvl)}</span><span class="why">${esc(o.why)}</span></div>`).join('');
  return `<section class="card"><h3>Big names kept off the ranking</h3>${off}
    <p class="note">Named here, not quietly priced as pre-token.</p></section>`;
}
function scoreCard() {
  const v = R.validation, c = R.counts, vc = R.farmEcon.verdictCounts, b = R.bandHonesty;
  return `<section class="card grow"><h3>How the model scored, held out</h3>
    ${kv('Value miss, walk-forward median', `×${v.value.wfMiss.toFixed(2)}`)}
    ${kv('Value miss, 5-fold held-out', `×${v.value.medianMiss.toFixed(2)}`)}
    ${kv('Odds Brier / AUC', `${v.odds.brier.toFixed(3)} / ${v.odds.auc.toFixed(3)}`)}
    ${kv('Inside the stated P25–P75', `${pct(b.measured)} of ${pct(b.stated)}`)}
    ${kv('Inside the stated P10–P90', `${pct(b.measured90)} of ${pct(b.stated90)}`)}
    ${kv('Clean price comps fitted on', `${R.comps} · cap ${money(R.cap)}`)}
    ${kv('Rows clearing the $25/h line', `${vc.FARM} of ${c.ranked} FARM`)}
    ${kv('Watchlist in the top 20', `${c.watchTop20}/20 · median ★ #${c.medianWatchRank}`)}
    <p class="note">Scored only on data the fit never saw. Printed
    coefficients re-apply to ${R.refitCheck.within2}/${R.refitCheck.n} rows
    within ±2%.</p></section>`;
}
function termsCard(kind) {
  const rows = R.termsInOrder;
  if (kind === 'value') {
    const coef = R.valueCoef.map((m) => `${m.reading} ` + m.rows.map(([, w]) => sgn(w)).join(' ')).join(' · ');
    return `<section class="card"><h3>What earns a place in the price fit</h3>
      <table><tr><th>Added in this order</th><th>Median miss</th><th>Walk-fwd</th><th></th></tr>
      ${rows.map((t) => `<tr><td>${esc(t.term)}</td><td>×${t.valueMiss.toFixed(2)}</td>
        <td>${t.wfMiss ? `×${t.wfMiss.toFixed(2)}` : '—'}</td>
        <td class="${t.kept ? 'kept' : 'out'}">${t.base ? 'base' : t.kept ? 'kept' : 'out'}</td></tr>`).join('')}
      </table><p class="note">Coefficients (intercept, size, curve, age,
      growth, chains): ${coef}. A term stays only if removing it worsens the
      held-out miss; decoys fail in the open.</p></section>`;
  }
  const oddsCoef = R.oddsCoef.map(([, w]) => sgn(w)).join(' ');
  return `<section class="card"><h3>What earns a place in the odds fit</h3>
    <table><tr><th>Added in this order</th><th>Brier</th><th>AUC</th><th></th></tr>
    ${rows.map((t) => `<tr><td>${esc(t.term)}</td><td>${t.brier.toFixed(3)}</td>
      <td>${t.auc.toFixed(3)}</td>
      <td class="${t.kept ? 'kept' : 'out'}">${t.base ? 'base' : t.kept ? 'kept' : 'out'}</td></tr>`).join('')}
    </table><p class="note">Logit weights in printed order: ${oddsCoef}.
    ${R.keptTerms.length} of 5 candidate terms survived re-measurement;
    full labels in the file view.</p></section>`;
}
function bandsCard() {
  const b = R.bandHonesty;
  return `<section class="card grow"><h3>Do the printed ranges hold up?</h3>
    <table><tr><th>Range</th><th>Promised</th><th>Measured</th></tr>
    <tr><td>Value P25–P75</td><td>${pct(b.stated)}</td><td>${pct(b.measured)}</td></tr>
    <tr><td>Value P10–P90</td><td>${pct(b.stated90)}</td><td>${pct(b.measured90)}</td></tr>
    <tr><td>Rank band, 120 refits</td><td>P10–P90</td><td>printed per row</td></tr>
    <tr><td>Odds deciles</td><td>stated</td><td>off by ${(b.oddsMae * 100).toFixed(1)} pts</td></tr></table>
    <p class="note">Printed at measured coverage, not hoped-for coverage.
    Decoys rejected: ${R.placebos.map((p) => esc(p.name)).join(', ')}.</p>
    ${kv('Odds deciles tested on', `${R.peers} peers`)}</section>`;
}
function controls(shown, total) {
  const cats = [...new Set(R.rows.map((r) => r.category))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
  const chip = (group, val, label) => `<button class="chip ${{ verdict: verdictFilter, pos: posFilter }[group] === val ? 'on' : ''}"
    data-group="${group}" data-val="${val}">${label}</button>`;
  const vc = R.farmEcon.verdictCounts;
  return `<div class="controls">
    ${chip('verdict', 'all', `All ${R.counts.ranked}`)}${chip('verdict', 'FARM', `FARM ${vc.FARM}`)}
    ${chip('verdict', 'THIN', `THIN ${vc.THIN}`)}${chip('verdict', 'PASS', `PASS ${vc.PASS}`)}
    <input id="q" type="search" placeholder="search name / slug" value="${esc(query)}">
    <select id="cat"><option value="all">all categories</option>${cats.map((c) =>
      `<option ${c === catFilter ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <select id="chain"><option value="all">all chains</option>${chains.map((c) =>
      `<option ${c === chainFilter ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    ${chip('pos', 'all', 'All ranks')}${chip('pos', '25', 'Top 25')}${chip('pos', '50', 'Top 50')}
    ${chip('pos', 'watch', '★ Watchlist')}
    <select id="sort">${[['rank', 'sort: rank'], ['implied', 'sort: implied'], ['odds', 'sort: odds'],
      ['perHour', 'sort: net $/h'], ['tvl', 'sort: TVL']].map(([k, l]) =>
      `<option value="${k}" ${k === sortKey ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="stake">${[3000, 6000, 12000].map((s) =>
      `<option value="${s}" ${s === stake ? 'selected' : ''}>stake $${s / 1000}k</option>`).join('')}</select>
    <button id="csv">CSV ↓</button><button id="json">JSON ↓</button>
    <span class="showing">showing ${shown} of ${total} · click a row to open it</span></div>`;
}
function filteredRows() {
  const rows = R.rows.filter((r) =>
    (verdictFilter === 'all' || r.farm.verdict === verdictFilter) &&
    (catFilter === 'all' || r.category === catFilter) &&
    (chainFilter === 'all' || r.chains.includes(chainFilter)) &&
    (posFilter === 'all' || (posFilter === 'watch' ? r.watchlist : r.rank <= Number(posFilter))) &&
    (!query || `${r.name} ${r.slug} ${r.chains.join(' ')}`.toLowerCase().includes(query.toLowerCase())));
  const key = { rank: (r) => r.rank, implied: (r) => -r.implied, odds: (r) => -r.odds,
    perHour: (r) => -farmOf(r).perHour, tvl: (r) => -r.tvl }[sortKey];
  return rows.sort((a, b) => key(a) - key(b));
}
function boardTable(rows, limit, slim = false) {
  const body = rows.slice(0, limit).map((r) => { const f = farmOf(r);
    return `<tr data-slug="${r.slug}"><td>${r.rank}</td>
    <td class="proto">${esc(r.name)}${r.watchlist ? ' ★' : ''}
      <span class="sub">#${r.rankLo}–${r.rankHi} · ${esc(r.category)} · ${esc(r.chains[0] || '')}</span></td>
    <td>${money(r.tvl)}</td>
    <td class="${(r.change7d ?? 0) < 0 ? 'neg' : 'pos'}">${r.change7d === null ? '—' : `${r.change7d >= 0 ? '+' : '−'}${Math.abs(r.change7d).toFixed(1)}%`}</td>
    <td>${r.age === null ? 'undated' : `${r.age.toFixed(1)}y`}</td>
    <td><span class="oddsbar"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}</td>
    <td><b>${money(r.implied)}</b> <span class="dim">${money(r.lo)}–${money(r.hi)}</span></td>
    ${slim ? '' : `<td>$${Math.round(f.expected)}</td><td>$${Math.round(f.gas)}</td><td>$${Math.round(f.carry)}</td><td>${f.hours.toFixed(1)}h</td>`}
    <td><span class="badge b-${r.farm.verdict}">${r.farm.verdict}</span></td>
    <td class="${f.perHour < 0 ? 'neg' : 'pos'}"><b>$${Math.round(f.perHour)}/h</b></td></tr>`; }).join('');
  return `<table class="board"><tr><th>#</th><th>Protocol</th><th>TVL</th><th>7D</th><th>Age</th>
    <th>Launch odds</th><th>Implied (P25–P75)</th>${slim ? '' : '<th>Target</th><th>Gas</th><th>Carry</th><th>Hours</th>'}
    <th>Verdict</th><th>Net $/h</th></tr>${body}</table>`;
}
function dossierStrip(r) {
  const d = R.derivation, f = r.farm;
  return `<section class="card"><h3>One row, opened up — #${r.rank} ${esc(r.name)}</h3>
   <div class="tri">
    <div><h4>Building the number</h4>
      ${kv('Three age readings', d.readings.map((x) => money(Math.pow(10, x.logValue))).join(' · '))}
      ${kv(`Mean value × odds ${pct(r.odds, 1)}`, money(r.implied))}
      ${kv('P25–P75 range', `${money(r.lo)} – ${money(r.hi)}`)}
      ${kv(`Category effect, ${esc(r.category)}`, `${sgn(r.catEffect)} log10`)}
      ${kv('Rank band, 120 refits', `#${r.rankLo}–#${r.rankHi}`)}</div>
    <div><h4>Farming it on $6,000 for 10 weeks</h4>
      ${kv('Expected drop capture, 35% share', `$${Math.round(f.expected)}`)}
      ${kv(`Gas on ${esc(f.chain)} · carry at 4%`, `−$${Math.round(f.gas)} · −$${Math.round(f.carry)}`)}
      ${kv('Net after both', `$${Math.round(f.net)}`)}
      ${kv('Time it takes', `${f.hours.toFixed(1)} hours`)}
      ${kv('Net per hour · verdict', `$${f.perHour.toFixed(1)}/h · <span class="badge b-${f.verdict}">${f.verdict}</span>`)}</div>
    <div><h4>Priced neighbours</h4>
      <table><tr><th>Peer</th><th>TVL</th><th>Cap</th><th>Cap/TVL</th></tr>
      ${r.nearPeers.slice(0, 3).map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td>
        <td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('')}</table>
      <p class="note">Full five-step plan and sensitivity sit in the file
      view — every row opens the same way.</p></div>
   </div></section>`;
}
function floorStrip() {
  return `<div class="floor"><b>The worst rows on the board:</b>
    ${R.floorRows.map((f) => `#${f.rank} ${esc(f.name)} $${f.perHour.toFixed(0)}/h`).join(' · ')}
    <span>Carry is charged on every row, so a PASS verdict loses money
    farmed — FARM means the wage clears, nothing more.</span></div>`;
}
function boardView() {
  const rows = filteredRows();
  return `<div class="cols">
   <div class="rail">${titleCard('The ranking')}${censusCard()}${offBoardCard()}${scoreCard()}</div>
   <div class="centre">
     <section class="card"><h3>Every pre-token protocol, priced</h3>
       ${controls(Math.min(11, rows.length), rows.length)}${boardTable(rows, 11)}
       <p class="note">${R.farmEcon.verdictCounts.FARM} of ${R.counts.ranked} rows clear the
       $25/h wage line at a $6,000 stake over 10 weeks. Target is the expected
       drop before gas and carry; the rank band comes from 120 refits.</p></section>
     ${dossierStrip(demo())}${floorStrip()}
     <section class="card"><h3>The $25-an-hour line, counted</h3>
       <div class="tri">
        <div>${kv('At or above it', `${R.farmEcon.verdictCounts.FARM} FARM`)}
        ${kv('Below it, still positive', `${R.farmEcon.verdictCounts.THIN} THIN`)}</div>
        <div>${kv('Lose money farmed', `${R.farmEcon.verdictCounts.PASS} PASS`)}
        ${kv('Median FARM row nets', `$${Math.round(R.farmEcon.medianFarmNetPerHour)}/h`)}</div>
        <div><p class="note" style="margin:0">Gas for six transactions:
        ${R.farmEcon.gasExamples.map(([c, g]) => `${c} $${Math.round(g)}`).join(' · ')}.
        Hours per plan ${R.farmEcon.hoursMin.toFixed(1)}–${R.farmEcon.hoursMax.toFixed(1)}h
        by chain count.</p></div>
       </div></section>
   </div>
   <div class="rail">${termsCard('value')}${termsCard('odds')}${bandsCard()}</div>
  </div>${footer()}`;
}
function footer() {
  return `<footer><span>Token Radar · implied value is this dashboard's own estimate, not a promise ·
    source: ${esc(R.source)}</span><span>clean comps cap/TVL in [0.05, 2], n=${R.comps}</span></footer>`;
}
function calibration() {
  const rows = R.validation.deciles.filter((d) => d.n > 0).map((d) =>
    `<tr><td>${pct(d.stated)}</td><td><span class="bar" style="width:${Math.round(d.realised * 80)}px"></span></td>
     <td>${pct(d.realised)}</td><td>n=${d.n}</td></tr>`).join('');
  return `<table><tr><th>Stated</th><th></th><th>Happened</th><th></th></tr>${rows}</table>
    <p class="note">Held-out deciles across ${R.peers} peers; stated odds land
    within ${(R.bandHonesty.oddsMae * 100).toFixed(1)} points on average.</p>`;
}
function oddsCurve() {
  const pts = R.oddsCurve, W = 640, H = 118, px = (y) => 36 + y / 7 * (W - 52), py = (o) => H - 22 - o * (H - 38);
  const line = pts.map((p) => `${px(p.years).toFixed(1)},${py(p.odds).toFixed(1)}`).join(' ');
  const r = demo();
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Age against launch odds">
    ${[0, .25, .5, .75, 1].map((o) => `<line x1="36" x2="${W - 16}" y1="${py(o)}" y2="${py(o)}" stroke="#dde3ec"/>
      <text x="2" y="${py(o) + 3}" font-size="10" fill="#66738a">${pct(o)}</text>`).join('')}
    <polyline points="${line}" fill="none" stroke="#3b4fd8" stroke-width="2.5"/>
    ${r.age ? `<circle cx="${px(Math.min(7, r.age))}" cy="${py(r.odds)}" r="4.5" fill="#17202b"/>
      <text x="${px(Math.min(7, r.age)) - 10}" y="${py(r.odds) - 9}" font-size="11" font-weight="700">${esc(r.name)} ${pct(r.odds)}</text>` : ''}
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((y) => `<text x="${px(y) - 3}" y="${H - 6}" font-size="10" fill="#66738a">${y}y</text>`).join('')}
  </svg><p class="note">Years tracked with no token, against launch odds at
  ${esc(r.name)}'s size and category, from the printed logit. Category
  launch-rate effects: ${R.catRates.slice(0, 6).map(([c, v]) => `${esc(c)} ${sgn(v)}`).join(' · ')}.</p>`;
}
function sensitivityTable() {
  const sens = R.sensitivity;
  return `<table class="sens"><tr><th>Drop share \\ position</th>${sens.positions.map((p) =>
    `<th>$${p / 1000}k</th>`).join('')}</tr>
    ${sens.shares.map((sh, i) => `<tr><td>${pct(sh)}${sh === 0.35 ? ' (plan)' : ''}</td>${
      sens.grid[i].map((v) => `<td class="${v < 0 ? 'neg' : ''}">$${Math.round(v)}/h</td>`).join('')}</tr>`).join('')}
    </table><p class="note">Net $/h for the opened row if farmers end up
    splitting a smaller or larger share of supply. Gas and carry are charged
    in every cell.</p>`;
}
function detailView() {
  const r = demo(), d = R.derivation, f = r.farm;
  const parts = d.readings.map((x) => `<div class="kv"><span>${x.reading}: ${x.parts.map(([l, feat, w]) =>
    `${esc(l)} ${feat.toFixed(2)}×${sgn(w)}`).join(' · ')}</span>
    <b>${money(Math.pow(10, x.logValue))}</b></div>`).join('');
  const oddsParts = d.oddsParts.map(([l, feat, w]) => `${esc(l)} ${feat.toFixed(2)}×${sgn(w)}`).join(' · ');
  return `<div class="cols detail">
   <div class="rail wide">${titleCard('Protocol file')}
    <section class="card grow"><h3>Row #${r.rank} of ${R.counts.ranked}, in full</h3><h2>${esc(r.name)}</h2>
     <p class="rankline">${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL,
     ${r.age ? `${r.age.toFixed(1)} years tracked` : 'undated'}, ${r.change7d === null ? '7d unreported' :
     `${r.change7d >= 0 ? '+' : '−'}${Math.abs(r.change7d).toFixed(1)}% in 7d`}, no token recorded.
     Launch odds ${pct(r.odds)}, implied <b>${money(r.implied)}</b> (${money(r.lo)}–${money(r.hi)}),
     rank band #${r.rankLo}–#${r.rankHi}.</p>
     <h4>Building the number, term by term</h4>${parts}
     <div class="kv"><span>Odds logit: ${oddsParts} · base rate ${pct(d.baseRate)}</span><b>${pct(r.odds, 1)}</b></div>
     <div class="kv"><span>Implied = mean value × odds · TVL halved / doubled</span>
       <b>${money(r.implied)} · ${money(r.sens.half)} / ${money(r.sens.double)}</b></div>
     <h4>Farming it on $6,000 for 10 weeks</h4>
     ${kv(`Expected drop capture · gas (${esc(f.chain)}) · carry 4%`,
       `$${Math.round(f.expected)} · −$${Math.round(f.gas)} · −$${Math.round(f.carry)}`)}
     ${kv('Net / per hour · verdict',
       `$${Math.round(f.net)} / $${f.perHour.toFixed(1)}h · <span class="badge b-${f.verdict}">${f.verdict}</span>`)}
     <h4>Priced neighbours</h4>
     <table><tr><th>Peer</th><th>TVL</th><th>Market cap</th><th>Cap/TVL</th></tr>
     ${r.nearPeers.map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td>
       <td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('')}</table>
     <h4>The ten-week plan</h4><ol class="plan">${f.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    </section></div>
   <div class="centre">
     <section class="card"><h3>The ranking this row sits in</h3>
       ${controls(10, R.counts.ranked)}${boardTable(R.rows, 10, true)}
       <p class="note">Row #${r.rank} opened on the left; every other row
       opens the same way. Target, gas, carry and hours for all rows are on
       the ranking view.</p></section>
     <section class="card"><h3>Age against launch odds</h3>${oddsCurve()}</section>
     ${floorStrip()}
     <section class="card"><h3>Pay by verdict, whole board</h3>
       <table><tr><th>Verdict</th><th>Rows</th><th>P25</th><th>Median</th><th>P75</th></tr>
       ${['FARM','THIN','PASS'].map((v) => { const d = R.farmEcon.distribution[v];
         return `<tr><td><span class="badge b-${v}">${v}</span></td><td>${d.n}</td>
         <td>$${Math.round(d.p25)}</td><td><b>$${Math.round(d.median)}</b></td>
         <td>$${Math.round(d.p75)}</td></tr>`; }).join('')}</table>
</section>
   </div>
   <div class="rail">
     <section class="card"><h3>Stated odds vs what happened</h3>${calibration()}</section>
     <section class="card"><h3>If the drop share moves</h3>${sensitivityTable()}</section>
     <section class="card grow"><h3>Category launch rates, fitted</h3>
       ${R.catRates.slice(0, 8).map(([c, v]) => kv(esc(c), sgn(v))).join('')}
       <p class="note">Logit shift per category, shrunk toward zero. A
       category with a history of launching lifts every row inside it; the
       effect is printed so it can be argued with.</p></section>
   </div>
  </div>${footer()}`;
}
function filteredView() {
  const rows = filteredRows(), dist = R.farmEcon.distribution;
  const distRows = ['FARM', 'THIN', 'PASS'].map((v) => `<tr><td><span class="badge b-${v}">${v}</span></td>
    <td>${dist[v].n}</td><td>$${Math.round(dist[v].p25)}</td><td><b>$${Math.round(dist[v].median)}</b></td>
    <td>$${Math.round(dist[v].p75)}</td></tr>`).join('');
  const r = demo(), f = r.farm;
  return `<div class="cols">
   <div class="rail">${titleCard('Filtered ranking')}${censusCard()}
     <section class="card"><h3>Pay by verdict</h3>
       <table><tr><th>Verdict</th><th>Rows</th><th>P25</th><th>Median</th><th>P75</th></tr>${distRows}</table>
       <p class="note">Net $/h after gas and carry. The median FARM row
       targets $${Math.round(R.farmEcon.farmMedian.target)} with
       $${Math.round(R.farmEcon.farmMedian.gas)} of gas over
       ${R.farmEcon.farmMedian.hours.toFixed(1)}h, netting
       $${Math.round(R.farmEcon.medianFarmNetPerHour)}/h.</p></section>
     <section class="card grow"><h3>The $25-an-hour line, counted</h3>
       ${kv('Rows at or above it', `${R.farmEcon.verdictCounts.FARM} FARM`)}
       ${kv('Rows below it but positive', `${R.farmEcon.verdictCounts.THIN} THIN`)}
       ${kv('Rows that lose money farmed', `${R.farmEcon.verdictCounts.PASS} PASS`)}
       ${kv('Hours per plan, by chain count', `${R.farmEcon.hoursMin.toFixed(1)}–${R.farmEcon.hoursMax.toFixed(1)}h`)}
       <p class="note">Gas for six transactions by chain:
       ${R.farmEcon.gasExamples.map(([c, g]) => `${c} $${Math.round(g)}`).join(' · ')}.
       Stake, horizon and the 35% farmer share are the same on every row, so
       verdicts compare like with like.</p></section></div>
   <div class="centre">
     <section class="card"><h3>${verdictFilter === 'all' ? 'Every row, unfiltered' : `${verdictFilter} rows only`}</h3>
       ${controls(Math.min(11, rows.length), rows.length)}${boardTable(rows, 11)}
       <p class="note">${R.farmEcon.verdictCounts.FARM} of ${R.counts.ranked} rows clear the
       $25/h line at $6,000 over 10 weeks; target is the expected drop before
       gas and carry.</p></section>
     <div class="duo">
       <section class="card"><h3>If the drop share moves</h3>${sensitivityTable()}</section>
       <section class="card"><h3>Stated odds vs what happened</h3>${calibration()}</section>
     </div>${floorStrip()}
   </div>
   <div class="rail">
     <section class="card grow"><h3>Opened row — #${r.rank} of ${R.counts.ranked}</h3><h2>${esc(r.name)}</h2>
       <p class="rankline">${money(r.implied)} implied · ${pct(r.odds)} launch odds ·
       <span class="badge b-${f.verdict}">${f.verdict} $${Math.round(f.perHour)}/h</span></p>
       <p class="rankline">${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL,
       no token recorded. Worth ${money(r.implied / Math.max(r.odds, 0.01))} if it launches,
       range ${money(r.lo)}–${money(r.hi)}, rank band #${r.rankLo}–#${r.rankHi}.</p>
       <h4>Building the number</h4>
       ${kv('Three age readings', R.derivation.readings.map((x) => money(Math.pow(10, x.logValue))).join(' · '))}
       ${kv(`Mean value × odds ${pct(r.odds, 1)}`, money(r.implied))}
       ${kv(`Category effect, ${esc(r.category)}`, `${sgn(r.catEffect)} log10`)}
       <h4>Farming it on $6,000 for 10 weeks</h4>
       ${kv('Drop capture · gas+carry', `$${Math.round(f.expected)} · −$${Math.round(f.gas + f.carry)}`)}
       ${kv('Net / per hour · time', `$${Math.round(f.net)} / $${f.perHour.toFixed(1)}h · ${f.hours.toFixed(1)}h`)}
       <h4>Priced neighbours</h4>
       <table><tr><th>Peer</th><th>TVL</th><th>Cap</th><th>Cap/TVL</th></tr>
       ${r.nearPeers.map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td>
         <td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('')}</table>
       <h4>The ten-week plan</h4><ol class="plan">${f.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
     </section>${bandsCard()}</div>
  </div>${footer()}`;
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}
function render() {
  $('#page').innerHTML = view === 'detail' ? detailView() : view === 'filtered' ? filteredView() : boardView();
  bind();
}
function bind() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('change', fn); };
  on('#cat', (e) => { catFilter = e.target.value; render(); });
  on('#chain', (e) => { chainFilter = e.target.value; render(); });
  on('#sort', (e) => { sortKey = e.target.value; render(); });
  on('#stake', (e) => { stake = Number(e.target.value); render(); });
  const q = $('#q');
  if (q) q.addEventListener('input', (e) => { query = e.target.value;
    const pos = q.selectionStart; render(); const nq = $('#q'); nq.focus(); nq.setSelectionRange(pos, pos); });
  document.querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => {
    if (ch.dataset.group === 'verdict') verdictFilter = ch.dataset.val; else posFilter = ch.dataset.val;
    render();
  }));
  const csv = $('#csv'), json = $('#json');
  if (csv) csv.addEventListener('click', () => download('token-radar.csv',
    'rank,name,slug,implied_usd,odds,verdict,net_per_hour\n' + filteredRows().map((r) =>
      [r.rank, `"${r.name}"`, r.slug, r.implied, r.odds.toFixed(3), r.farm.verdict,
       farmOf(r).perHour.toFixed(1)].join(',')).join('\n'), 'text/csv'));
  if (json) json.addEventListener('click', () => download('token-radar.json',
    JSON.stringify(filteredRows(), null, 2), 'application/json'));
  document.querySelectorAll('tr[data-slug]').forEach((tr) =>
    tr.addEventListener('click', () => { detailSlug = tr.dataset.slug; view = 'detail'; render(); }));
}
render();
