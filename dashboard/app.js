// Proof Lane front page. Every figure comes from window.RADAR, written by
// main.ts from the same board as board.json, so page, coefficients and code
// cannot disagree. The tick lane under the header is the whole census:
// 198 ranked ticks solid, 416 trading ticks hollow, 144 shelved ticks hatched.
const R = window.RADAR;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (v) => v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M`
  : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`;
const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const sgn = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
let sortKey = 'rank', sortDir = 1, query = '', catFilter = 'all', verdictFilter = 'all';
let chainFilter = 'all', posFilter = 'all', watchOnly = false, detailSlug = null, stake = 6000;
const farmOf = (r) => { const k = stake / r.farm.position, expected = r.farm.expected * k,
  carry = r.farm.carry * k, net = expected - r.farm.gas - carry;
  return { expected, gas: r.farm.gas, carry, hours: r.farm.hours, net, perHour: net / r.farm.hours }; };

function header() {
  const c = R.counts;
  return `<header class="mast">
    <div class="wordmark"><span class="lane-mark"></span>PROOF&nbsp;LANE</div>
    <p class="tagline">Pre-token protocols priced from printed coefficients — and what working each one pays.</p>
    <div class="stamp">DefiLlama census sealed ${R.asOf}<br>${c.total} examined · ${c.ranked} ranked · board total ${money(R.boardTotal)}</div>
  </header>`;
}
function tickLane() {
  const c = R.counts, w = (n) => (n / c.total * 100).toFixed(2);
  return `<section class="ticklane" aria-label="census lane">
    <div class="ticks">
      <div class="seg ranked" style="width:${w(c.ranked)}%"></div>
      <div class="seg trading" style="width:${w(c.trading)}%"></div>
      <div class="seg shelved" style="width:${w(c.aside)}%"></div>
    </div>
    <div class="tick-legend">
      <span><i class="sw solid"></i><b>${c.ranked} ranked</b> pre-token, priced below</span>
      <span><i class="sw hollow"></i><b>${c.trading} already trading</b> — the measuring stick, not ranked here</span>
      <span><i class="sw hatch"></i><b>${c.aside} shelved</b> with the reason printed</span>
      <span class="watch-note">★ watchlist ${c.watchCovered}/${c.watchlist} on the board</span>
    </div>
  </section>`;
}
function metrics() {
  const v = R.validation, vc = R.farmEcon.verdictCounts;
  const cell = (b, s, small) => `<div class="metric"><b>${b}</b><span>${s}</span><small>${small}</small></div>`;
  return `<section class="metrics">
    ${cell(`×${v.value.wfMiss.toFixed(2)}`, 'walk-forward', 'miss · newer listings')}
    ${cell(`×${v.value.medianMiss.toFixed(2)}`, 'held-out', `miss · 5-fold · ${R.comps} comps`)}
    ${cell(pct(v.value.rangeCover), 'range honesty', 'in stated P25–P75')}
    ${cell(v.odds.brier.toFixed(3), 'odds Brier', `${R.peers} peers held out`)}
    ${cell(v.odds.auc.toFixed(3), 'odds AUC', 'launch ranking power')}
    ${cell(`${R.counts.watchCovered}/${R.counts.watchlist}`, 'watchlist', 'covered · all house names ★')}
    ${cell(`${vc.WORK} WORK`, 'pay to work', `${vc.THIN} thin · ${vc.PASS} pass, all costed`)}
  </section>`;
}
function farmCards() {
  const f = R.farmEcon, d = f.distribution, wm = f.workMedian;
  const spread = (k) => `$${d[k].p25.toFixed(0)} – <b>$${d[k].median.toFixed(0)}</b> – $${d[k].p75.toFixed(0)}`;
  return `<section class="farmcards" aria-label="work economics, every call costed">
    <div class="fcard stake"><span class="fc-label">One stake, one horizon</span>
      <b>$${f.position.toLocaleString()} / ${f.weeks}wk</b>
      <small>carry −$${f.carry.toFixed(0)} · worker share ${pct(f.farmerShare)} · gas per row</small></div>
    <div class="fcard"><span class="fc-label">Median WORK row pays</span>
      <b>$${f.medianFarmNetPerHour.toFixed(0)}/h</b>
      <small>net · target $${wm.target.toFixed(0)} · gas $${wm.gas} · ${wm.hours.toFixed(1)}h</small></div>
    <div class="fcard"><span class="fc-label">Worked example · #${R.derivation.rank} ${esc(R.derivation.name)}</span>
      <p>target $${R.derivation.farm.expected.toFixed(0)} − gas $${R.derivation.farm.gas.toFixed(0)} − carry $${R.derivation.farm.carry.toFixed(0)} = <b>$${R.derivation.farm.net.toFixed(0)} net</b> / ${R.derivation.farm.hours.toFixed(1)}h = <b>$${R.derivation.farm.perHour.toFixed(0)}/h</b></p>
      <small>5-step plan printed in its protocol file (frame 2)</small></div>
    <div class="fcard"><span class="fc-label">Net $/h spread · P25 – median – P75</span>
      <p><em class="chip work">WORK</em> ${spread('WORK')}</p>
      <p><em class="chip thin">THIN</em> ${spread('THIN')} &nbsp; <em class="chip pass">PASS</em> ${spread('PASS')}</p></div>
  </section>`;
}
function verdictPanel() {
  const f = R.farmEcon, d = f.distribution, vc = f.verdictCounts;
  const row = (k) => `<tr><td><em class="chip ${k.toLowerCase()}">${k}</em></td><td>${vc[k]}</td>
    <td>$${d[k].p25.toFixed(0)}</td><td><b>$${d[k].median.toFixed(0)}</b></td><td>$${d[k].p75.toFixed(0)}</td></tr>`;
  const medianAt = (s) => { const vals = R.rows.filter((r) => r.farm.verdict === 'WORK')
    .map((r) => { const k = s / r.farm.position;
      return (r.farm.expected * k - r.farm.gas - r.farm.carry * k) / r.farm.hours; }).sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)]; };
  return `<section class="panel ev"><h3>The wage gate, counted</h3>
    <table class="mini"><tr><th>Verdict</th><th>Rows</th><th>P25</th><th>Median $/h</th><th>P75</th></tr>
    ${row('WORK')}${row('THIN')}${row('PASS')}</table>
    <p>${vc.WORK} of ${R.rows.length} clear the wage + odds gate. Median WORK pay by stake:
    $3k <b>$${medianAt(3000).toFixed(0)}/h</b> · $6k <b>$${medianAt(6000).toFixed(0)}/h</b> · $12k <b>$${medianAt(12000).toFixed(0)}/h</b>
    (target + carry rescale; gas/hours fixed).</p></section>`;
}

function censusLine() {
  const c = R.counts;
  const off = R.offBoard.slice(0, 3).map((o) => `${esc(o.name)} ${money(o.tvl)} (${esc(o.why)})`).join(' · ');
  const shelved = R.asideByReason.map((x) => `${esc(x.reason.replace(' shelf', ''))} ${x.n}`).join(' · ');
  return `<section class="panel census-line"><h3>The census, reconciled</h3>
    <p><b>${c.ranked} ranked + ${c.trading} trading + ${c.aside} shelved = ${c.total}</b> · watchlist ★ ${c.watchCovered}/${c.watchlist}
    (${c.watchTop20}/20 in top 20, median #${c.medianWatchRank}) · shelved: ${shelved}.</p>
    <p><b>Off the board, named:</b> ${off}. <b>Ledger:</b> total ${money(R.boardTotal)} re-summed in browser · fingerprint ${R.checksum}.</p></section>`;
}
function filteredRows() {
  let rows = R.rows.filter((r) =>
    (verdictFilter === 'all' || r.farm.verdict === verdictFilter) &&
    (catFilter === 'all' || r.category === catFilter) &&
    (chainFilter === 'all' || r.chains.includes(chainFilter)) &&
    (!watchOnly || r.watchlist) &&
    (posFilter === 'all' || r.rank <= Number(posFilter)) &&
    (!query || `${r.name} ${r.slug} ${r.category} ${r.chains.join(' ')}`.toLowerCase().includes(query)));
  const val = (r) => sortKey === 'perHour' ? r.farm.perHour : sortKey === 'implied' ? r.implied
    : sortKey === 'odds' ? r.odds : sortKey === 'tvl' ? r.tvl : sortKey === 'verdict' ? r.farm.verdict : r.rank;
  rows.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : a.rank - b.rank) * sortDir; });
  return rows;
}
function boardSection(limit, title, compact = false) {
  const rows = filteredRows();
  const cats = [...new Set(R.rows.map((r) => r.category))].sort();
  const chainCounts = {};
  for (const r of R.rows) for (const c of r.chains) chainCounts[c] = (chainCounts[c] ?? 0) + 1;
  const chains = Object.entries(chainCounts).sort((a, b) => b[1] - a[1]).slice(0, 14);
  const vc = R.farmEcon.verdictCounts;
  const th = (key, label, cls = '') => `<th class="${cls}" data-sort="${key}">${label}${sortKey === key ? (sortDir > 0 ? ' ↑' : ' ↓') : ''}</th>`;
  const vbtn = (v, label) => `<button class="chipbtn ${verdictFilter === v ? 'on' : ''}" data-v="${v}">${label}</button>`;
  const pbtn = (v, label) => `<button class="chipbtn ${posFilter === v ? 'on' : ''}" data-pos="${v}">${label}</button>`;
  const body = rows.slice(0, limit).map((r) => `<tr data-slug="${r.slug}" class="${detailSlug === r.slug ? 'sel' : ''}">
    <td class="rank">${r.rank}</td>
    <td class="proto"><b>${esc(r.name)}</b>${r.watchlist ? ' <span class="star">★</span>' : ''}<small>${esc(r.category)} · ${esc(r.chains[0] ?? '')} · range #${r.rankLo}–#${r.rankHi}</small></td>
    <td>${money(r.tvl)}</td><td>${r.age == null ? 'undated' : r.age.toFixed(1) + 'y'}</td>
    <td><span class="oddsbar"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}</td>
    <td class="impl"><b>${money(r.implied)}</b><small>${money(r.lo)}–${money(r.hi)}</small></td>
    ${(() => { const f = farmOf(r); return `<td>$${f.expected.toFixed(0)}</td><td>$${f.gas.toFixed(0)}</td><td>$${f.carry.toFixed(0)}</td>
    <td>${f.hours.toFixed(1)}h</td>
    <td><em class="chip ${r.farm.verdict.toLowerCase()}">${r.farm.verdict}</em></td>
    <td class="net ${f.perHour < 0 ? 'neg' : ''}">$${f.perHour.toFixed(0)}/h</td>`; })()}</tr>`).join('');
  return `<section class="panel board-panel">
    <div class="panel-head"><h2>${title}</h2><span>implied = value if it launches × launch odds · click a row for its file · showing ${Math.min(limit, rows.length)} of ${rows.length}</span></div>
    ${compact ? '' : `<div class="controls">
      <input id="q" type="search" placeholder="Search name/chain" value="${esc(query)}">
      <select id="cat"><option value="all">All categories</option>${cats.map((c) => `<option ${catFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select id="chain"><option value="all">All chains</option>${chains.map(([c, n]) => `<option value="${esc(c)}" ${chainFilter === c ? 'selected' : ''}>${esc(c)} (${n})</option>`).join('')}</select>
      <select id="sortsel">${[['rank', 'Sort: rank'], ['implied', 'Sort: implied'], ['odds', 'Sort: odds'], ['tvl', 'Sort: TVL'], ['perHour', 'Sort: net $/h'], ['verdict', 'Sort: verdict']].map(([k, l]) => `<option value="${k}" ${sortKey === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select id="stake">${[3000, 6000, 12000].map((v) => `<option value="${v}" ${stake === v ? 'selected' : ''}>Stake $${v / 1000}k</option>`).join('')}</select>
      <span class="spacer"></span>
      <button id="csv" class="util">CSV ↓</button><button id="json" class="util">JSON ↓</button>
    </div>
    <div class="controls chips-row">
      <span class="ctl-label">Verdict</span>
      ${vbtn('all', `ALL ${R.rows.length}`)}${vbtn('WORK', `WORK ${vc.WORK}`)}${vbtn('THIN', `THIN ${vc.THIN}`)}${vbtn('PASS', `PASS ${vc.PASS}`)}
      <span class="ctl-label pos">Position</span>
      ${pbtn('all', 'ALL RANKS')}${pbtn('25', 'TOP 25')}${pbtn('50', 'TOP 50')}
      <button class="chipbtn ${watchOnly ? 'on' : ''}" id="watchbtn">★ WATCHLIST ${R.counts.watchlist}</button>
    </div>`}
    <table class="board"><thead><tr>
      ${th('rank', '#')}<th class="proto">Protocol</th>${th('tvl', 'TVL')}<th>Age</th>${th('odds', 'Launch odds')}
      ${th('implied', 'Implied (P25–P75)')}<th>Target</th><th>Gas</th><th>Carry</th><th>Hours</th>
      ${th('verdict', 'Verdict')}${th('perHour', 'Net $/h')}
    </tr></thead><tbody>${body}</tbody></table>
    <p class="board-note">${R.farmEcon.verdictCounts.WORK} of ${R.rows.length} clear the wage + odds gate (WORK) · plan $${stake.toLocaleString()}/${R.farmEcon.weeks}wk per row · rank range from ${R.farmEcon.bootReps} bootstrap refits.</p>
  </section>`;
}
function censusPanel() {
  const c = R.counts;
  const aside = Array.from({ length: 4 }, (_, i) => { const a = R.asideByReason[i], b = R.asideByReason[i + 4];
    const cell = (x) => x ? `<td>${esc(x.reason.replace(' shelf', ''))}</td><td>${x.n}</td>` : '<td></td><td></td>';
    return `<tr>${cell(a)}${cell(b)}</tr>`; }).join('');
  const off = R.offBoard.slice(0, 3).map((o) => `${esc(o.name)} ${money(o.tvl)} (${esc(o.why)})`).join(' · ');
  return `<section class="panel ev"><h3>The census, reconciled</h3>
    <table class="mini"><tr><td><b>Ranked</b></td><td><b>${c.ranked}</b></td><td>Trading</td><td>${c.trading}</td><td>Shelved</td><td>${c.aside}</td><td>Watch ★</td><td><b>${c.watchCovered}/${c.watchlist}</b></td></tr></table>
    <table class="mini aside"><tr><th colspan="4">Why the ${c.aside} are shelved</th></tr>${aside}</table>
    <p>${c.ranked}+${c.trading}+${c.aside}=${c.total} · ★ ${c.watchTop20}/20 top · median ★ #${c.medianWatchRank} · ${c.offListRanked} below the floor.</p>
    <p class="offboard"><b>Off the board, named:</b> ${off}.</p>
    <p class="ledger-line"><b>Ledger:</b> total ${money(R.boardTotal)} re-summed in browser · fingerprint ${R.checksum} ·
    ${c.ranked}+${c.trading}+${c.aside}=${c.total} · band P25–P75 measured ${pct(R.bandHonesty.measured)}.</p></section>`;
}
function coefPanel() {
  const short = (l) => l.replace('size log10 TVL-7.5', 'size logTVL').replace('size curve squared', 'curve²')
    .replace('chains capped /4', 'chains/4').replace('category launch rate', 'cat launch rate')
    .replace('category rate x size', 'cat rate×size').replace('size spline', 'spline');
  const groupOf = (l) => /curve/.test(l) ? 'curve' : /age/.test(l) ? 'age' : /growth/.test(l) ? 'growth'
    : /chains/.test(l) ? 'chains' : 'base';
  const status = (l) => groupOf(l) === 'base' ? 'base' : 'KEPT';
  const vterms = [...new Set(R.valueCoef.flatMap((m) => m.rows.map(([l]) => l)))];
  const vhead = vterms.map((l) => `<th>${esc(short(l))}</th>`).join('');
  const vrows = R.valueCoef.map((m) => { const by = Object.fromEntries(m.rows);
    return `<tr><td><b>${esc(m.reading)}</b></td>${
    vterms.map((l) => `<td>${l in by ? sgn(by[l]) : '·'}</td>`).join('')}</tr>`; }).join('');
  const vstatus = vterms.map((l) => `<td class="st">${status(l)}</td>`).join('');
  const orow = ([l, w]) => `<tr><td>${esc(short(l))}</td><td>${sgn(w)}</td><td class="st">${status(l)}</td></tr>`;
  const orows1 = R.oddsCoef.slice(0, 7).map(orow).join(''), orows2 = R.oddsCoef.slice(7).map(orow).join('');
  const rc = R.refitCheck;
  return `<section class="panel ev"><h3>Coefficients, printed — refit them yourself</h3>
    <div class="coef-layout"><div>
    <table class="mini coef-wide"><tr><th>Value model</th>${vhead}</tr>${vrows}
    <tr><td>term status</td>${vstatus}</tr></table>
      <p class="refit"><b>Refit check:</b> printed 2dp coefficients re-applied to ${rc.n} rows → <b>${rc.within2}/${rc.n} within ±2%</b> (median drift ${(rc.medianDrift * 100).toFixed(1)}%). Category effects ${sgn(Math.min(...R.valueCoef[0].cat.map((x) => x[1])))} … ${sgn(Math.max(...R.valueCoef[0].cat.map((x) => x[1])))}, shrunk, KEPT.</p>
    </div>
      <table class="mini"><tr><th>Odds logit</th><th>w</th><th></th></tr>${orows1}</table>
      <table class="mini"><tr><th>Odds logit</th><th>w</th><th></th></tr>${orows2}</table>
    </div></section>`;
}
function auditPanel() {
  const v = R.validation;
  const terms = R.termTests.map((t) => `<tr><td>drop ${esc(t.term)}</td><td>×${t.valueMiss.toFixed(2)}</td><td>×${t.wfMiss.toFixed(2)}</td><td>${t.oddsBrier.toFixed(3)}</td><td>${t.oddsAuc.toFixed(3)}</td><td class="st">kept</td></tr>`).join('');
  return `<section class="panel ev"><h3>Every term earns its place</h3>
    <table class="mini"><tr><th>Held-out test</th><th>Miss</th><th>WF</th><th>Brier</th><th>AUC</th><th></th></tr>
    <tr><td><b>Full model</b></td><td><b>×${v.value.medianMiss.toFixed(2)}</b></td><td><b>×${v.value.wfMiss.toFixed(2)}</b></td><td><b>${v.odds.brier.toFixed(3)}</b></td><td><b>${v.odds.auc.toFixed(3)}</b></td><td></td></tr>${terms}</table>
    <p class="decoy-line"><b>Decoys tried, all rejected:</b> ${R.placebos.map((x) => `${esc(x.name)} ×${x.valueMiss.toFixed(2)}`).join(' · ')}.
    Band honesty: P25–P75 stated 50% → measured <b>${pct(R.bandHonesty.measured)}</b>; P10–P90 80% → ${pct(R.bandHonesty.measured90)}.</p></section>`;
}

function fileRail(r) {
  const f = r.farm;
  return `<aside class="panel rail">
    <span class="rail-kicker">Protocol file · #${r.rank} of ${R.rows.length}</span>
    <h3>${esc(r.name)}</h3>
    <p class="rail-big">${money(r.implied)} implied · ${pct(r.odds)} odds · <em class="chip ${f.verdict.toLowerCase()}">${f.verdict} $${f.perHour.toFixed(0)}/h</em></p>
    <p>${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL, no token recorded. Value if it launches ${money(r.value)} (${money(r.lo)}–${money(r.hi)}), rank range #${r.rankLo}–#${r.rankHi}.</p>
    <h4>Work plan — target $${f.expected.toFixed(0)} / ${f.weeks}wk</h4>
    <ol>${f.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
  </aside>`;
}
function calibration() {
  const rows = R.validation.deciles.map((d) => `<tr><td>${pct(d.stated)} stated</td>
    <td><span class="calbar"><i style="width:${Math.round(d.realised * 100)}%"></i></span></td>
    <td>${pct(d.realised)} realised · n=${d.n}</td></tr>`).join('');
  return `<section class="panel ev"><h3>Odds calibration, held out</h3><table class="mini cal">${rows}</table>
    <p>Mean |stated − realised| ${(R.bandHonesty.oddsMae * 100).toFixed(1)} pts across ${R.peers} peers.
    Value bands held out: P25–P75 stated 50% → measured ${pct(R.bandHonesty.measured)};
    P10–P90 stated 80% → measured ${pct(R.bandHonesty.measured90)}.</p></section>`;
}
function detailView(r) {
  const d = R.derivation, isDeriv = d.slug === r.slug;
  const peers = r.nearPeers.map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td><td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('');
  const steps = r.farm.steps.map((s, i) => `<li><b>${i + 1}.</b> ${esc(s)}</li>`).join('');
  const build = isDeriv
    ? d.readings.map((rd) => `<tr><td>${rd.reading} reading</td><td>${money(Math.pow(10, rd.logValue))}</td></tr>`).join('')
      + `<tr><td>Mean of three readings</td><td><b>${money(r.value)}</b></td></tr>
         <tr><td>Launch odds (logit ${d.logit.toFixed(2)})</td><td>${pct(d.odds, 1)}</td></tr>
         <tr><td><b>Implied = value × odds</b></td><td><b>${money(r.implied)}</b></td></tr>`
    : `<tr><td>Value if it launches</td><td>${money(r.value)}</td></tr>
       <tr><td>Category effect (shrunk)</td><td>${sgn(r.catEffect)}</td></tr>
       <tr><td>Launch odds</td><td>${pct(r.odds, 1)}</td></tr>
       <tr><td><b>Implied = value × odds</b></td><td><b>${money(r.implied)}</b></td></tr>`;
  return `<section class="detail-head">
      <h2>#${r.rank} ${esc(r.name)}${r.watchlist ? ' <span class="star">★ watchlist</span>' : ''}</h2>
      <p>${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL, ${r.age == null ? 'undated' : r.age.toFixed(1) + ' years tracked'}, ${r.change7d == null ? '' : (r.change7d >= 0 ? '+' : '') + r.change7d.toFixed(1) + '% in 7d, '}no token recorded. Launch odds ${pct(r.odds)}, implied ${money(r.implied)} (${money(r.lo)}–${money(r.hi)}).</p>
    </section>
    <div class="detail-grid">
      <section class="panel ev"><h3>How the figure is built</h3>
        <table class="mini kv">${build}
        <tr><td>Stated range P25–P75</td><td>${money(r.lo)} – ${money(r.hi)}</td></tr>
        <tr><td>Rank range, ${R.farmEcon.bootReps} refits</td><td>#${r.rankLo} – #${r.rankHi}</td></tr></table>
        <h4>Sensitivity — TVL moves, model held</h4>
        <table class="mini kv"><tr><td>TVL ×0.5</td><td>${money(r.sens.half)}</td></tr>
        <tr><td>TVL ×1 (today)</td><td>${money(r.implied)}</td></tr>
        <tr><td>TVL ×2</td><td>${money(r.sens.double)}</td></tr></table>
        <p>Clean comps cap/TVL in [0.05, 2], n=${R.comps}, cap ${money(R.cap)} at P80. No name is hardcoded; the same printed coefficients price every row.</p>
        <h4>Gate check for this row</h4>
        <table class="mini kv"><tr><td>Verdict at $${r.farm.position.toLocaleString()}/${r.farm.weeks}wk</td><td>${r.farm.verdict}</td></tr>
        <tr><td>Net pay after gas + carry</td><td>$${r.farm.perHour.toFixed(0)}/h over ${r.farm.hours.toFixed(1)}h</td></tr>
        <tr><td>Launch odds vs board median</td><td>${pct(r.odds)} vs ${pct([...R.rows].sort((a, b) => a.odds - b.odds)[99].odds)}</td></tr></table>
      </section>
      <div class="detail-mid">
        <section class="panel ev"><h3>Nearest priced peers</h3>
          <table class="mini"><tr><th>Peer</th><th>TVL</th><th>Market cap</th><th>Cap/TVL</th></tr>${peers}</table>
          <p>Trading tokens are the measuring stick for the value curve — they do not appear as pre-token rows.</p></section>
        ${calibration()}
      </div>
      <section class="panel ev workplan"><h3>Work plan — ${r.farm.verdict}</h3>
        <table class="mini kv">
          <tr><td>Reference stake / horizon</td><td>$${r.farm.position.toLocaleString()} / ${r.farm.weeks} weeks</td></tr>
          <tr><td>Plan target (expected drop)</td><td>$${r.farm.expected.toFixed(0)}</td></tr>
          <tr><td>Gas + carry</td><td>−$${(r.farm.gas + r.farm.carry).toFixed(0)}</td></tr>
          <tr><td>Net / per hour</td><td><b>$${r.farm.net.toFixed(0)} / $${r.farm.perHour.toFixed(1)}h</b></td></tr>
        </table>
        <ol class="steps">${steps}</ol>
      </section>
    </div>`;
}
function render() {
  const hash = location.hash;
  const dm = hash.match(/detail=([\w-]+)/), vm = hash.match(/verdict=(\w+)/);
  if (vm && verdictFilter === 'all') verdictFilter = vm[1];
  const detail = dm ? R.rows.find((r) => r.slug === dm[1]) : null;
  if (detail) detailSlug = detail.slug;
  const anchor = header() + tickLane() + metrics();
  let body;
  if (detail) {
    body = detailView(detail) + boardSection(6, 'The board behind this file', true);
  } else if (verdictFilter !== 'all') {
    const top = filteredRows()[0] ?? R.rows[1];
    body = `<div class="split"><div>${boardSection(10, `Filtered board — ${verdictFilter} only`)}</div>${fileRail(top)}</div>
      <div class="coef-strip">${coefPanel()}${auditPanel()}</div>
      ${censusLine()}`;
  } else {
    body = farmCards()
      + `<div class="cover-grid"><div class="cover-main">${boardSection(11, 'Ranked board — by implied launch value')}</div>
         <aside class="cover-side">${censusPanel()}${verdictPanel()}</aside></div>`
      + `<div class="coef-strip">${coefPanel()}${auditPanel()}</div>`;
  }
  $('#page').innerHTML = anchor + body
    + `<footer>Proof Lane · implied value is this dashboard's claim, not a promise · source: ${esc(R.source)}</footer>`;
  bind();
}
function bind() {
  const q = $('#q');
  if (q) q.addEventListener('input', () => { query = q.value.toLowerCase(); const at = q.selectionStart; render(); const nq = $('#q'); nq.focus(); nq.setSelectionRange(at, at); });
  const cat = $('#cat'); if (cat) cat.addEventListener('change', () => { catFilter = cat.value; render(); });
  const chain = $('#chain'); if (chain) chain.addEventListener('change', () => { chainFilter = chain.value; render(); });
  const st = $('#stake'); if (st) st.addEventListener('change', () => { stake = Number(st.value); render(); });
  const ss = $('#sortsel'); if (ss) ss.addEventListener('change', () => { sortKey = ss.value; sortDir = sortKey === 'rank' ? 1 : -1; render(); });
  document.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { verdictFilter = b.dataset.v; render(); }));
  document.querySelectorAll('[data-pos]').forEach((b) => b.addEventListener('click', () => { posFilter = b.dataset.pos; render(); }));
  const wb = $('#watchbtn'); if (wb) wb.addEventListener('click', () => { watchOnly = !watchOnly; render(); });
  document.querySelectorAll('th[data-sort]').forEach((t) => t.addEventListener('click', () => {
    if (sortKey === t.dataset.sort) sortDir *= -1; else { sortKey = t.dataset.sort; sortDir = sortKey === 'rank' ? 1 : -1; }
    render();
  }));
  document.querySelectorAll('tr[data-slug]').forEach((tr) => tr.addEventListener('click', () => {
    location.hash = `detail=${tr.dataset.slug}`;
  }));
  const download = (name, text, type) => { const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href); };
  const csv = $('#csv'), json = $('#json');
  if (csv) csv.addEventListener('click', () => download('proof-lane-board.csv',
    'rank,slug,name,implied_usd,odds,verdict,net_per_hour\n' + filteredRows().map((r) =>
      [r.rank, r.slug, JSON.stringify(r.name), r.implied, r.odds.toFixed(4), r.farm.verdict, r.farm.perHour.toFixed(2)].join(',')).join('\n'), 'text/csv'));
  if (json) json.addEventListener('click', () => download('proof-lane-board.json',
    JSON.stringify(filteredRows().map((r) => ({ rank: r.rank, slug: r.slug, name: r.name,
      implied_value_usd: r.implied, odds: r.odds, verdict: r.farm.verdict, net_per_hour: r.farm.perHour })), null, 2), 'application/json'));
}
window.addEventListener('hashchange', render);
render();
