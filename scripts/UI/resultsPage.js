// Results overlay for in-game use + legacy page mode fallback

// Inject style once
function ensureResultsStyle() {
  if (document.getElementById('results-overlay-style')) return;
  const css = `
.results-overlay-root{position:fixed;inset:0;z-index:10010;display:flex;align-items:center;justify-content:center;pointer-events:auto;opacity:0;animation:fadeInOverlay 0.4s ease forwards}
@keyframes fadeInOverlay{from{opacity:0}to{opacity:1}}
.results-card{width:min(520px,90vw);border-radius:18px;background:linear-gradient(180deg,rgba(30,30,35,.9),rgba(25,25,30,.9));box-shadow:0 20px 60px rgba(0,0,0,.45);backdrop-filter:blur(6px);color:#fff;font-family:Quicksand,system-ui,sans-serif;overflow:hidden;opacity:0;transform:scale(0.92);animation:fadeInCard 0.5s ease 0.15s forwards}
@keyframes fadeInCard{from{transform:scale(0.92);opacity:0}to{transform:scale(1);opacity:1}}
.results-card .hdr{display:flex;flex-direction:column;align-items:center;gap:8px;padding:16px 20px;background:rgba(255,255,255,.05)}
.results-card .hdr img{width:52px;height:52px;border-radius:14px;object-fit:cover}
.results-card .hdr .name{font-weight:800;font-size:16px}
.results-card .meta{padding:16px 20px 0 20px;text-align:center}
.results-card .title{font-weight:800;font-size:20px;line-height:1.2}
.results-card .artist{opacity:.8;margin-top:2px}
.results-card .rank-wrap{display:flex;align-items:center;justify-content:center;padding:24px 0}
.results-card .rank-img{width:180px;height:auto;filter:drop-shadow(0 4px 12px rgba(0,0,0,.7))}
.results-card .score{padding:4px 20px 0 20px;font-size:36px;font-weight:800;letter-spacing:1px;text-align:center}
.results-card .chips{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:10px 20px 0}
.chip{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);font-weight:700}
.chip .star{color:#ffd25e;font-size:16px}
.results-card .diff{opacity:.85;text-align:center;padding:4px 20px 0}
.results-card .stats{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:18px 20px}
.stat{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:10px;text-align:center}
.stat .label{font-size:12px;opacity:.8}
.stat .value{font-size:22px;font-weight:800}
.results-card .judges{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:0 20px 20px}
.judge{border-radius:10px;padding:8px;text-align:center;font-weight:800}
.jg-great{background:rgba(102,204,255,.12);color:#66ccff}
.jg-ok{background:rgba(136,179,0,.12);color:#88b300}
.jg-meh{background:rgba(255,204,34,.12);color:#ffcc22}
.jg-miss{background:rgba(237,17,33,.12);color:#ed1121}
.results-actions{display:flex;gap:10px;justify-content:center;padding:12px 16px;border-top:1px solid rgba(255,255,255,.08)}
.results-actions .btn{padding:10px 24px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;font-weight:700;cursor:pointer;transition:all .2s ease}
.results-actions .btn:hover{transform:translateY(-2px);box-shadow:0 4px 12px rgba(0,0,0,.3)}
.results-actions .btn.primary{background:#00c2ff;border-color:#00c2ff;color:#00131a}
.results-actions .btn.primary:hover{background:#00d4ff}
`;
  const style = document.createElement('style');
  style.id = 'results-overlay-style';
  style.textContent = css;
  document.head.appendChild(style);
}

function formatScore(n){return (Number(n)||0).toLocaleString();}
function formatAcc(n){const v = Number(n)||0;return v.toFixed(2)+"%";}
function mapRankToImage(rank){
  const r = String(rank||'').toUpperCase();
  const known = ['SS','S','A','B','C','D','F'];
  const key = known.includes(r)? r : 'D';
  return `sprites/rank-${key}.png`;
}

async function resolveStarsFromStore(mapId, diffName){
  try{
    if(!mapId || !window.osuMapStore) return null;
    const m = await window.osuMapStore.getMap(mapId);
    const list = m?.difficulties || m?.beatmaps || [];
    const dn = (diffName||'').trim().toLowerCase();
    const found = list.find(d => (d.version||d.diffName||d.name||'').trim().toLowerCase() === dn);
    const stars = found?.stars ?? found?.sr ?? found?.difficulty_rating;
    return (typeof stars === 'number') ? stars : null;
  }catch(_){return null;}
}

export async function showResultsOverlay(summary, opts={}){
  ensureResultsStyle();
  const onRetry = opts.onRetry || null;
  const onQuit = opts.onQuit || null;

  // Fade out in-game score HUD if present
  try{
    const hud = window.playback?.scoreOverlay?._root;
    if(hud){ 
      hud.style.transition = 'opacity .6s ease'; 
      hud.style.opacity = '0'; 
      hud.style.pointerEvents='none'; 
    }
  }catch(_){}

  // Fade out background dim (lighten it)
  try{
    const bgUrl = document.body?.dataset?.bgUrl;
    if(bgUrl){
      document.body.style.transition = 'background-image .6s ease';
      // Reduce dim from 0.95 to 0.3 for results screen
      document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.3), rgba(0,0,0,0.3)), url('${bgUrl}')`;
    }
  }catch(_){}

  // Container
  const root = document.createElement('div');
  root.className = 'results-overlay-root';
  root.id = 'results-overlay';
  const host = document.getElementById('game-area') || document.body;
  host.appendChild(root);

  const card = document.createElement('div');
  card.className = 'results-card';
  root.appendChild(card);

  // Header: player avatar + name
  const hdr = document.createElement('div');
  hdr.className = 'hdr';
  const avatar = document.createElement('img');
  const playerName = window.game?.playerName || 'osuplayer1';
  avatar.src = window.game?.profileImage || 'sprites/pfp.png';
  avatar.alt = playerName;
  const name = document.createElement('div');
  name.className = 'name'; name.textContent = playerName;
  hdr.appendChild(avatar); hdr.appendChild(name);
  card.appendChild(hdr);

  // Meta: title/artist
  const meta = document.createElement('div'); meta.className = 'meta';
  const title = document.createElement('div'); title.className = 'title'; title.textContent = summary?.title || 'Unknown';
  const artist = document.createElement('div'); artist.className = 'artist'; artist.textContent = summary?.artist || '';
  meta.appendChild(title); meta.appendChild(artist); card.appendChild(meta);

  // Rank image (no circular background)
  const rankWrap = document.createElement('div'); rankWrap.className = 'rank-wrap';
  const rankImg = document.createElement('img'); rankImg.className = 'rank-img'; rankImg.src = mapRankToImage(summary?.rank); rankImg.alt = summary?.rank||'';
  rankWrap.appendChild(rankImg); card.appendChild(rankWrap);

  // Score
  const score = document.createElement('div'); score.className = 'score'; score.textContent = formatScore(summary?.score||0);
  card.appendChild(score);

  // Stars chip and diff name
  const chips = document.createElement('div'); chips.className = 'chips';
  const starChip = document.createElement('div'); starChip.className = 'chip';
  const starIcon = document.createElement('span'); starIcon.className = 'star'; starIcon.textContent = '★';
  const starVal = document.createElement('span'); starVal.className = 'val'; starVal.textContent = '';
  starChip.appendChild(starIcon); starChip.appendChild(starVal); chips.appendChild(starChip);
  card.appendChild(chips);
  const diff = document.createElement('div'); diff.className = 'diff'; diff.textContent = summary?.diffName || '';
  card.appendChild(diff);

  // Accuracy & Combo
  const stats = document.createElement('div'); stats.className = 'stats';
  const sAcc = document.createElement('div'); sAcc.className = 'stat'; sAcc.innerHTML = `<div class="label">ACCURACY</div><div class="value">${formatAcc(summary?.accuracy||0)}</div>`;
  const sCombo = document.createElement('div'); sCombo.className = 'stat'; sCombo.innerHTML = `<div class="label">MAX COMBO</div><div class="value">${formatScore(summary?.combo||0)}x</div>`;
  stats.appendChild(sAcc); stats.appendChild(sCombo); card.appendChild(stats);

  // Judgements
  const judges = document.createElement('div'); judges.className = 'judges';
  const c = summary?.counts || {great:0,good:0,meh:0,miss:0};
  const jGreat = document.createElement('div'); jGreat.className = 'judge jg-great'; jGreat.textContent = `GREAT ${formatScore(c.great||0)}`;
  const jOk = document.createElement('div'); jOk.className = 'judge jg-ok'; jOk.textContent = `GOOD ${formatScore(c.good||0)}`;
  const jMeh = document.createElement('div'); jMeh.className = 'judge jg-meh'; jMeh.textContent = `MEH ${formatScore(c.meh||0)}`;
  const jMiss = document.createElement('div'); jMiss.className = 'judge jg-miss'; jMiss.textContent = `MISS ${formatScore(c.miss||0)}`;
  [jGreat,jOk,jMeh,jMiss].forEach(x=>judges.appendChild(x));
  card.appendChild(judges);

  // Actions
  const actions = document.createElement('div'); actions.className = 'results-actions';
  const btnRetry = document.createElement('button'); btnRetry.className = 'btn primary'; btnRetry.textContent = 'Retry';
  const btnQuit = document.createElement('button'); btnQuit.className = 'btn'; btnQuit.textContent = 'Quit';
  actions.append(btnRetry, btnQuit); card.appendChild(actions);

  btnRetry.onclick = () => { if(onRetry) onRetry(); };
  btnQuit.onclick = () => { if(onQuit) onQuit(); };

  // Fill stars if possible
  const stars = await resolveStarsFromStore(summary?.mapId, summary?.diffName);
  if (stars != null) starVal.textContent = stars.toFixed(2);
  else starVal.textContent = (typeof summary?.stars === 'number' ? summary.stars.toFixed(2) : '') || '';

  return root;
}

// ---- Legacy page mode (gradetest.html) fallback ----
(function pageMode(){
  if (document.currentScript && /resultsPage\.js$/i.test(document.currentScript.src)) {
    // If loaded directly on a standalone page, render from session storage
    document.addEventListener('DOMContentLoaded', async () => {
      const raw = sessionStorage.getItem('osu:lastResult');
      let summary = null; try{ summary = raw ? JSON.parse(raw) : null; }catch(_){ summary = null; }
      if (!summary) return;
      await showResultsOverlay(summary, {
        onRetry: () => {
          if (!summary || !summary.mapId) { window.location.href = 'index.html'; return; }
          const params = new URLSearchParams({ map: summary.mapId, diff: summary.diffName||'', bid: summary.diffBid||'' });
          window.location.href = `game.html?${params.toString()}`;
        },
        onQuit: () => {
          sessionStorage.setItem('osu:autoOpenBeatmaps', '1');
          if (summary && summary.mapId) {
            const autoSelectData = { mapId: String(summary.mapId), diffName: summary.diffName||undefined, diffBid: summary.diffBid? String(summary.diffBid):undefined };
            Object.keys(autoSelectData).forEach(k=>{ if(!autoSelectData[k]) delete autoSelectData[k]; });
            if (autoSelectData.mapId) sessionStorage.setItem('osu:autoSelectMap', JSON.stringify(autoSelectData));
          }
          window.location.href = 'index.html';
        }
      });
    });
  }
})();

export default { showResultsOverlay };


