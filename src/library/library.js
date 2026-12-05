/* Import once, then render from the in-memory library. UI never owns archive parsing. */
(() => {
  const maps = new Map();
  const urls = new Map();
  let selectedId = null, selectedBid = null, query = '', renderFrame = 0;
  let starMin = 0, starMax = Infinity; // FilterControl star rating range (upper 10 = no limit)
  const list = document.querySelector('.beatmapListContainer');
  const text = (block, key) => block.match(new RegExp('^\\s*' + key + '\\s*:\\s*(.*)$', 'mi'))?.[1]?.trim() || '';
  const section = (source, name) => source.match(new RegExp('\\[' + name + '\\]([\\s\\S]*?)(?=\\n\\[|$)', 'i'))?.[1] || '';
  const number = (value, fallback) => value !== '' && Number.isFinite(Number(value)) ? Number(value) : fallback;
  const positive = value => Number(value) > 0 ? String(value) : '';
  const entryText = entry => new Promise((resolve, reject) => entry.getText(resolve, reject));
  const entryBlob = (entry, mime) => new Promise((resolve, reject) => {
    if (!entry) return resolve(null);
    entry.getBlob(mime, blob => blob ? resolve(blob) : reject(new Error('Could not extract ' + entry.name)), reject);
  });
  function filesIn(dir) { return dir.children.flatMap(entry => entry.directory ? filesIn(entry) : [entry]); }
  function getStarClass(stars) {
    if (stars >= 8.71) return 'sr-8-71';
    if (stars >= 8) return 'sr-8';
    if (stars >= 6.5) return 'sr-6-5';
    if (stars >= 5.3) return 'sr-5-3';
    if (stars >= 4) return 'sr-4';
    if (stars >= 2.7) return 'sr-2-7';
    if (stars >= 2) return 'sr-2';
    return 'sr-0';
  }
  window.osuStarClass = getStarClass;
  window.osuImportOsz = async (file, { metadata, preferredBid, signal } = {}) => {
    if (file.size > 350 * 1024 * 1024) throw new Error('This archive exceeds the 350 MB import limit.');
    const fs = new window.zip.fs.FS();
    await new Promise((resolve, reject) => fs.root.importBlob(file, resolve, reject));
    const entries = filesIn(fs.root).filter(entry => /\.osu$/i.test(entry.name));
    if (!entries.length) throw new Error('This archive does not contain any .osu maps.');
    const difficulties = [];
    let first = null;
    for (const entry of entries) {
      const source = (await entryText(entry)).replace(/\r/g, '');
      const general = section(source, 'General'), meta = section(source, 'Metadata');
      if (number(text(general, 'Mode'), 0) !== 0) continue;
      const difficulty = section(source, 'Difficulty');
      const objects = section(source, 'HitObjects').split('\n').filter(line => /^\d+,/.test(line));
      if (!objects.length) continue;
      const events = section(source, 'Events');
      const background = events.match(/^\s*0\s*,\s*-?\d+\s*,\s*"([^"]+)"/m)?.[1] || '';
      const od = number(text(difficulty, 'OverallDifficulty'), 5);
      const rawTiming = section(source, 'TimingPoints').split('\n').map(line => line.split(',').map(Number));
      const effects = rawTiming.filter(parts => parts.length >= 8).map(parts => ({ offset: parts[0], kiai: !!(parts[7] & 1) }));
      const times = rawTiming
        .filter(parts => parts.length >= 2 && parts[1] > 0)
        .map(parts => ({ offset: parts[0], beatLength: parts[1], meter: parts[2] || 4, kiai: !!(parts[7] & 1) }));
      const data = {
        name: text(meta, 'Version') || 'Unknown', bid: positive(text(meta, 'BeatmapID')),
        creator: text(meta, 'Creator'), ar: number(text(difficulty, 'ApproachRate'), od),
        cs: number(text(difficulty, 'CircleSize'), 4), hp: number(text(difficulty, 'HPDrainRate'), od), od,
        stars: null, mode: 0, circles: 0, sliders: 0, spinners: 0,
        length: Math.round(Number(objects.at(-1).split(',')[2]) / 1000), timingPoints: times, effectPoints: effects,
        audioName: text(general, 'AudioFilename'), background,
        previewTime: Math.max(0, number(text(general, 'PreviewTime'), 0)),
        hasVideo: /^\s*(?:Video|1)\s*,/m.test(events)
      };
      for (const object of objects) {
        const type = Number(object.split(',')[3]);
        if (type & 1) data.circles++;
        else if (type & 2) data.sliders++;
        else if (type & 8) data.spinners++;
      }
      difficulties.push(data);
      first ||= { general, meta, data, setId: positive(text(meta, 'BeatmapSetID')) };
    }
    if (!first) throw new Error('Only osu!standard maps are supported. No playable standard difficulty was found.');
    const setId = positive(metadata?.id) || first.setId || positive(file.name.match(/^(\d+)\b/)?.[1]);
    const existing = setId ? await window.osuMapStore.getMap(setId) : null;
    if (existing?.oszBlob) return existing;
    // Metadata is optional; failed providers must not stop local imports.
    let starData = metadata?.beatmaps;
    if (!starData && setId) {
      try {
        const result = await window.osuBeatmaps.json(`https://api.sayobot.cn/beatmapinfo?1=${setId}`, { signal, timeout: 5000 });
        starData = result.status === 0 && Array.isArray(result.data) ? result.data : [];
      } catch { starData = []; }
    }
    for (const diff of difficulties) {
      const remote = starData?.find(item => String(item.id || item.bid) === diff.bid || item.version === diff.name);
      const stars = remote?.difficulty_rating ?? remote?.star;
      if (stars != null && Number.isFinite(Number(stars))) diff.stars = Number(stars);
    }
    difficulties.sort((a, b) => (a.stars ?? 99) - (b.stars ?? 99));
    const preferred = difficulties.find(d => d.bid === String(preferredBid)) || first.data;
    const audioEntry = fs.root.getChildByName(preferred.audioName);
    if (!audioEntry) throw new Error('The map archive is missing its audio file.');
    const audioBlob = await entryBlob(audioEntry, /\.ogg$/i.test(audioEntry.name) ? 'audio/ogg' : 'audio/mpeg');
    const coverBlob = await entryBlob(fs.root.getChildByName(preferred.background), /\.png$/i.test(preferred.background) ? 'image/png' : 'image/jpeg');
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const map = {
      id: setId || crypto.randomUUID(), beatmapSetID: setId, title: text(first.meta, 'Title') || text(first.meta, 'TitleUnicode') || file.name,
      artist: text(first.meta, 'Artist') || text(first.meta, 'ArtistUnicode'), creator: text(first.meta, 'Creator'), source: text(first.meta, 'Source'),
      beatmapID: first.data.bid, audioBlob, coverBlob, oszBlob: file, difficulties,
      previewTime: preferred.previewTime, timingPoints: preferred.timingPoints, effectPoints: preferred.effectPoints, preferredBid: String(preferredBid || ''),
      status: metadata?.status || 'local', bpm: metadata?.bpm || (preferred.timingPoints[0] ? 60000 / preferred.timingPoints[0].beatLength : 0),
      hasVideo: difficulties.some(d => d.hasVideo), hasStoryboard: filesIn(fs.root).some(e => /\.osb$/i.test(e.name)), importedAt: Date.now(),
      rankedAt: metadata?.ranked_date || null, submittedAt: metadata?.submitted_date || null
    };
    await window.osuMapStore.saveMap(map);
    document.dispatchEvent(new CustomEvent('osu:map-installed', { detail: map }));
    return map;
  };
  function element(tag, className, value) {
    const node = document.createElement(tag);
    node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }
  function media(map) {
    if (!urls.has(map.id)) urls.set(map.id, {
      cover: map.coverBlob ? URL.createObjectURL(map.coverBlob) : '',
      audio: map.audioBlob ? URL.createObjectURL(map.audioBlob) : ''
    });
    return urls.get(map.id);
  }
  function starsLabel(diff) { return diff.stars == null ? '—' : Number(diff.stars).toFixed(2); }
  function createSet(map) {
    const wrapper = element('div', 'mapSet');
    wrapper.dataset.id = String(map.id);
    const item = element('button', 'beatmapItem');
    item.type = 'button';
    item.dataset.id = String(map.id);
    item.setAttribute('aria-expanded', 'false');
    const bg = element('span', 'beatmapItemBg');
    const cover = media(map).cover;
    if (cover) { bg.style.backgroundImage = `url("${cover}")`; warmCover(cover); }
    const content = element('span', 'beatmapContent');
    content.append(element('span', 'songTitle', map.title), element('span', 'artistName', map.artist));
    const tags = element('span', 'mapTags');
    tags.append(element('span', 'statusTag status-' + (map.status || 'local'), map.status || 'local'), element('span', 'modeTag', '◎'));
    for (const diff of map.difficulties) { const pip = window.osuDifficulty.apply(element('i', 'difficultyPip ' + getStarClass(diff.stars)),diff.stars); pip.dataset.bid = String(diff.bid || diff.name); tags.append(pip); }
    content.append(tags);
    // Lazer PanelBeatmapSet: white tab with a chevron that grows in when the set is expanded.
    const chevron = element('span', 'setChevron'); chevron.setAttribute('aria-hidden', 'true');
    item.append(chevron, bg, content);
    item.onclick = () => selectSet(map.id, null, { center: true });
    const group = element('div', 'difficultyGroup');
    const inner = element('div', 'difficultyGroupInner');
    for (const diff of map.difficulties) {
      const box = element('button', 'difficultyBox ' + getStarClass(diff.stars));
      window.osuDifficulty.apply(box,diff.stars);
      box.type = 'button';
      box.dataset.bid = String(diff.bid || diff.name);
      const name = element('span', 'difficultyName', diff.name);
      name.append(element('span', 'mapperName', ' mapped by ' + (diff.creator || map.creator || 'Unknown')));
      const details = element('span', 'difficultyDetails');
      const stars=element('span','difficultyStars');
      for(let i=0;i<10;i++){
        const star=element('span','miniStar starGlyph');
        if((diff.stars||0)<i+1)star.classList.add('unfilled');
        stars.append(star);
      }
      const tag = element('span', 'starTag'); tag.append(element('span', 'starGlyph'), starsLabel(diff));
      details.append(tag, stars);
      box.append(name, details);
      box.onclick = () => {
        if (selectedId === String(map.id) && selectedBid === String(diff.bid || diff.name)) return launch(map, diff);
        selectDifficulty(map, diff);
      };
      inner.append(box);
    }
    group.append(inner);
    wrapper.append(item, group);
    return wrapper;
  }
  function launch(map, diff) {
    if (window.osuMenu?.picking) return window.osuMenu.finishPick({ map, diff });
    window.osuMenuAudio?.stopPreview(false);
    return window.osuApp.play(map,diff);
  }
  function updateInfo(map, diff) {
    const box = document.getElementById('beatmapInfoBox');
    if (!box) return;
    box.querySelector('.infoTitle').textContent = map.title;
    box.querySelector('.infoArtist').textContent = map.artist;
    box.querySelector('.infoStarTag').replaceChildren(element('span', 'starGlyph'), starsLabel(diff));
    box.querySelector('.infoStarTag').className = 'infoStarTag ' + getStarClass(diff.stars);
    window.osuDifficulty.apply(box.querySelector('.infoStarTag'),diff.stars);
    for (const [cls, value] of [['HP', diff.hp], ['OD', diff.od], ['AR', diff.ar], ['CS', diff.cs]]) box.querySelector('.info' + cls).textContent = Number(value ?? 0).toFixed(1);
    const status = box.querySelector('.infoStatus');
    if (status) status.textContent = map.status || 'local';
    // Lazer BeatmapTitleWedge: difficulty name, "mapped by" and stat bars use the star colour
    // (gold once the star pill turns dark); count bars show each object type's share,
    // difficulty bars value / 10.
    box.style.setProperty('--info-accent', Number(diff.stars) >= 6.7 ? '#ffdf61' : window.osuDifficulty.colour(diff.stars));
    const version = box.querySelector('.infoVersion');
    if (version) version.replaceChildren(element('strong', 'infoDiffName', diff.name), ' mapped by ', element('span', 'infoMapper', diff.creator || map.creator || 'Unknown'));
    const summary = box.querySelector('.infoSummary');
    const objects = (diff.circles || 0) + (diff.sliders || 0) + (diff.spinners || 0);
    for (const [cls, value] of [['Circles', diff.circles], ['Sliders', diff.sliders], ['Spinners', diff.spinners]]) {
      const cell = box.querySelector('.info' + cls); cell.textContent = value ?? '\u2014';
      cell.parentElement.style.setProperty('--fill', objects ? (value || 0) / objects : 0);
    }
    for (const [cls, value] of [['HP', diff.hp], ['OD', diff.od], ['AR', diff.ar], ['CS', diff.cs]]) box.querySelector('.info' + cls).parentElement.style.setProperty('--fill', Math.min(1, Math.max(0, Number(value || 0) / 10)));
    if (summary) {
      const chip = (icon, text) => { const node = element('span', 'infoChip'); node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`; node.append(element('span', '', text)); return node; };
      summary.replaceChildren(
        chip('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', `${Math.floor((diff.length || 0) / 60)}:${String((diff.length || 0) % 60).padStart(2, '0')}`),
        chip('<path d="M8 3h8l4 18H4zM12 7v8l5-6"/>', String(Math.round(map.bpm || 0))));
    }
    document.documentElement.style.setProperty('--selection-info-bottom',box.getBoundingClientRect().bottom+'px');
    const scores = document.getElementById('leaderboardList');
    scores.replaceChildren();
    const entries = (map.leaderboard || []).filter(score => diff.bid && score.diffBid ? String(score.diffBid) === String(diff.bid) : score.diffName === diff.name).sort((a, b) => b.score - a.score).slice(0, 20);
    if (!entries.length) scores.append(element('div', 'scoreEntry placeholder', 'No scores yet. Be the first!'));
    entries.forEach((score, index) => {
      const row = element('button', 'scoreEntry'); row.type = 'button'; row.setAttribute('aria-label', `Score ${index + 1}: ${Number(score.score || 0).toLocaleString()}, open results`);
      const rank = element('span', 'rankNum', '#' + (index + 1));
      const avatar = element('img', 'entryPfp'); avatar.src = 'assets/pfp.png'; avatar.alt = '';
      const middle=element('div','entryMiddle');
      const date=element('span','entryDate',score.timestamp?scoreAge(score.timestamp):'local');if(score.timestamp)date.title=new Date(score.timestamp).toLocaleString();
      middle.append(date,element('span','playerName',score.player||'osuPlayer1'));
      // BeatmapLeaderboardScore: values turn lime when perfect (full combo / 100% accuracy).
      const combo=element('span','entryMetric'+(score.fullCombo?' perfect':''));combo.append(element('small','','MAX COMBO'),element('span','',`${score.combo||0}x`));
      const accuracy=element('span','entryMetric'+(Number(score.accuracy)>=100?' perfect':''));accuracy.append(element('small','','ACCURACY'),element('span','',`${Number(score.accuracy||0).toFixed(2)}%`));
      const right=element('div','entryRight');right.append(element('span','scorePill',Number(score.score||0).toLocaleString()));
      const rankName=['SS','S','A','B','C','D','F'].includes(score.rank)?score.rank:'D';
      const grade=element('span','entryRank grade-'+rankName),gradeImage=element('img','entryGrade');
      gradeImage.src=`assets/grades/GradeWhite-${rankName}.svg`;gradeImage.alt=rankName;grade.append(gradeImage);
      row.append(rank,avatar,middle,combo,accuracy,right,grade);scores.append(row);
      // Clicking a local score opens the results screen for it, alongside the other scores.
      row.onclick=()=>openScore(map,diff,score);
    });
  }
  // Short score age like lazer's leaderboard ("now", "5m", "3h", "2d", "4mos", "1yr").
  function scoreAge(timestamp){
    const s=Math.max(0,(Date.now()-timestamp)/1000),units=[[31536000,'yr'],[2592000,'mo'],[86400,'d'],[3600,'h'],[60,'m']];
    for(const [size,unit] of units)if(s>=size){const n=Math.floor(s/size);return n+unit+(n>1&&(unit==='yr'||unit==='mo')?'s':'');}
    return 'now';
  }
  async function openScore(map,diff,score){
    const results=await import(new URL('src/ui/results.js',document.baseURI).href);
    await results.showResultsOverlay({...score,mapId:map.id,title:map.title,artist:map.artist,mapper:diff.creator||map.creator,diffName:diff.name,diffBid:diff.bid,stars:diff.stars},
      {fresh:false,onRetry(){window.osuLibrary.playSelection();},onQuit(){}});
  }
  function revealSelectedDifficulty(){
    requestAnimationFrame(()=>{
      if(!document.body.classList.contains('view-beatmaps')||document.body.classList.contains('gaming'))return;
      const row=list.querySelector('.mapSet.selected .difficultyBox.extended');if(!row)return;
      const bounds=list.getBoundingClientRect(),rect=row.getBoundingClientRect();
      const delta=rect.top<bounds.top+12?rect.top-bounds.top-12:rect.bottom>bounds.bottom-12?rect.bottom-bounds.bottom+12:0;
      if(delta)window.osuSmoothScroll.to(list,list.scrollTop+delta);
    });
  }
  function selectDifficulty(map, diff) {
    selectedBid = String(diff.bid || diff.name);
    list.querySelectorAll('.difficultyBox').forEach(box => {
      const selected = box.closest('.mapSet').dataset.id === String(map.id) && box.dataset.bid === selectedBid;
      box.classList.toggle('extended', selected);
      box.setAttribute('aria-pressed', String(selected));
    });
    updateInfo(map, diff);
    revealSelectedDifficulty();
  }
  function selectSet(id, bid, { center = false, silent = false } = {}) {
    const map = maps.get(String(id));
    if (!map) return;
    const changed = selectedId !== String(id);
    selectedId = String(id);
    // FLIP only when the selection moves; measuring an unchanged list forces a full layout for nothing.
    const flip = changed && document.body.classList.contains('view-beatmaps') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const oldPositions = flip ? new Map([...list.children].filter(node => !node.hidden).map(node => [node, node.getBoundingClientRect().top])) : new Map();
    list.querySelectorAll('.mapSet').forEach(node => {
      const active = node.dataset.id === selectedId;
      node.classList.toggle('selected', active);
      node.querySelector('.beatmapItem').setAttribute('aria-expanded', String(active));
    });
    for (const [node, top] of oldPositions) {
      const delta = top - node.getBoundingClientRect().top;
      if (delta) node.animate([{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }], { duration: 360, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    const shown = visibleDifficulties(map), pool = shown.length ? shown : map.difficulties;
    const diff = pool.find(d => String(d.bid || d.name) === String(bid)) || pool.find(d => d.bid === map.preferredBid) || pool[0];
    selectDifficulty(map, diff);
    window.currentPlayingMap = map;
    if (changed && !silent && media(map).audio) window.osuMenuAudio?.playMap(map.id,{seek:document.body.classList.contains('view-beatmaps')});
    const background = document.querySelector('.pageBackground');
    if (changed && background && media(map).cover) {
      background.style.backgroundImage = `url("${media(map).cover}")`;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) background.animate([{ opacity: .2, transform: 'scale(1.035)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 500, easing: 'ease-out' });
    }
    if (center) setTimeout(() => list.querySelector(`.mapSet[data-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' }), 80);
    positionCarousel();
  }
  function positionCarousel() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      if (list.hidden || !document.body.classList.contains('view-beatmaps')) return;
      const bounds = list.getBoundingClientRect();
      const center = bounds.top + bounds.height / 2;
      // Measure the set box for collapsed sets (it equals the panel) so content-visibility:auto
      // sets stay skipped; reading the panel itself would force their layout every scroll frame.
      const positions = [...list.children].filter(set => !set.hidden).map(set => { const item = set.firstElementChild; return { item, rect: (set.classList.contains('selected') ? item : set).getBoundingClientRect() }; });
      for (const { item, rect } of positions) item.style.setProperty('--carousel-shift', Math.min(78, Math.abs(rect.top + rect.height / 2 - center) * .12) + 'px');
    });
  }
  // FilterControl criteria apply per difficulty (lazer filters beatmaps, then hides sets with
  // none left): the search matches set metadata or the difficulty name, the star range the
  // difficulty's own rating. Hidden difficulties also drop their panel pip.
  const diffKey = diff => String(diff.bid || diff.name);
  function difficultyMatches(map, diff) {
    const setText = [map.title, map.artist, map.creator, map.source].join(' ').toLowerCase();
    const textOk = !query || setText.includes(query) || String(diff.name || '').toLowerCase().includes(query);
    const starsOk = (starMin <= 0 && starMax === Infinity) || diff.stars == null || (diff.stars >= starMin - 1e-9 && diff.stars <= starMax + 1e-9);
    return textOk && starsOk;
  }
  function visibleDifficulties(map) { return map.difficulties.filter(diff => difficultyMatches(map, diff)); }
  function filter() {
    let count = 0;
    for (const node of list.children) {
      const map = maps.get(node.dataset.id); if (!map) continue;
      const shown = new Set(visibleDifficulties(map).map(diffKey));
      node.querySelectorAll('.difficultyBox').forEach(box => { box.hidden = !shown.has(box.dataset.bid); });
      node.querySelectorAll('.difficultyPip').forEach(pip => { pip.hidden = !shown.has(pip.dataset.bid); });
      node.hidden = !shown.size;
      count += shown.size;
    }
    const label = document.getElementById('localMapCount');
    if (label) label.textContent = `${count.toLocaleString()} match${count === 1 ? '' : 'es'}`;
    // Keep the selection on something visible, like lazer's carousel does after a filter.
    const map = maps.get(selectedId);
    if (map && document.body.classList.contains('view-beatmaps') && !document.body.classList.contains('gaming')) {
      const shown = visibleDifficulties(map);
      if (shown.length && !shown.some(d => diffKey(d) === selectedBid)) selectDifficulty(map, shown[0]);
      else if (!shown.length) { const next = [...list.children].find(node => !node.hidden); if (next) selectSet(next.dataset.id, null, { center: true }); }
    }
    positionCarousel();
  }
  /* Sort (lazer SortMode). Sets are reordered in the DOM; ties keep the current order. */
  const SORTS = {
    artist: ['Artist', (a, b) => text2(a.artist).localeCompare(text2(b.artist))],
    author: ['Author', (a, b) => text2(a.creator).localeCompare(text2(b.creator))],
    bpm: ['BPM', (a, b) => (a.bpm || 0) - (b.bpm || 0)],
    dateAdded: ['Date Added', (a, b) => (b.importedAt || 0) - (a.importedAt || 0)],
    dateRanked: ['Date Ranked', (a, b) => dateOf(b.rankedAt) - dateOf(a.rankedAt)],
    dateSubmitted: ['Date Submitted', (a, b) => dateOf(b.submittedAt) - dateOf(a.submittedAt)],
    difficulty: ['Difficulty', (a, b) => maxOf(a, 'stars') - maxOf(b, 'stars')],
    lastPlayed: ['Last Played', (a, b) => lastPlayed(b) - lastPlayed(a)],
    length: ['Length', (a, b) => maxOf(a, 'length') - maxOf(b, 'length')],
    source: ['Source', (a, b) => text2(a.source).localeCompare(text2(b.source))],
    title: ['Title', (a, b) => text2(a.title).localeCompare(text2(b.title))]
  };
  function text2(value) { return String(value || '').toLowerCase(); }
  function dateOf(value) { const t = value ? Date.parse(value) : NaN; return Number.isFinite(t) ? t : 0; }
  function maxOf(map, key) { return Math.max(0, ...map.difficulties.map(d => Number(d[key]) || 0)); }
  function lastPlayed(map) { return Math.max(0, ...(map.leaderboard || []).map(s => Number(s.timestamp) || 0)); }
  let sortMode = 'dateAdded';
  try { if (SORTS[localStorage.getItem('osu:sortMode')]) sortMode = localStorage.getItem('osu:sortMode'); } catch { /* storage unavailable */ }
  let sortQueued = false;
  function applySort() {
    sortQueued = false;
    const nodes = [...list.children], index = new Map(nodes.map((node, i) => [node, i]));
    const compare = SORTS[sortMode][1];
    const sorted = [...nodes].sort((x, y) => compare(maps.get(x.dataset.id), maps.get(y.dataset.id)) || index.get(x) - index.get(y));
    if (sorted.every((node, i) => node === nodes[i])) return;
    list.append(...sorted);
    positionCarousel();
    if (document.body.classList.contains('view-beatmaps')) list.querySelector('.mapSet.selected')?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  function queueSort() { if (!sortQueued) { sortQueued = true; queueMicrotask(applySort); } }
  function setSort(mode) {
    if (!SORTS[mode]) return;
    sortMode = mode;
    try { localStorage.setItem('osu:sortMode', mode); } catch { /* storage unavailable */ }
    document.dispatchEvent(new CustomEvent('osu:sort-changed', { detail: { mode, label: SORTS[mode][0] } }));
    applySort();
  }
  function add(map) {
    maps.set(String(map.id), map);
    window.osuMenuAudio?.registerTrack(map.id, { src: media(map).audio, cover: media(map).cover, artist: map.artist, title: map.title, previewTime: Math.max(0, map.previewTime || 0) / 1000, timingPoints: map.timingPoints?.length ? map.timingPoints : map.difficulties[0]?.timingPoints || [], effectPoints: map.effectPoints?.length ? map.effectPoints : map.difficulties[0]?.effectPoints || [] });
    const previous = list.querySelector(`.mapSet[data-id="${CSS.escape(String(map.id))}"]`);
    if (previous) previous.replaceWith(createSet(map));
    else list.append(createSet(map));
    filter();
    queueSort();
    if (window.osuMenu && !document.body.classList.contains('view-beatmaps')) prewarm?.();
  }
  const ready = window.osuMapStore.getAllMaps().then(all => { all.forEach(add); return all; }).catch(error => { window.osuToast?.('Your map library could not be opened: ' + error.message); return []; });
  // Lay the (hidden, content-visibility:hidden) song select out during idle time in the main
  // menu, so the first open reuses that layout instead of building it inside the transition.
  let prewarmQueued = false;
  const prewarm = () => { if (prewarmQueued) return; prewarmQueued = true; (window.requestIdleCallback || (f => setTimeout(f, 200)))(() => {
    prewarmQueued = false;
    if (!document.body.classList.contains('view-beatmaps')) void list.lastElementChild?.getBoundingClientRect();
  }, { timeout: 2000 }); };
  document.addEventListener('osu:menu-ready', () => ready.then(prewarm), { once: true });
  // Panel covers are full-size backgrounds; the GPU decodes each one the first time it is drawn,
  // which stalls the song select open and the first scroll by 30-150 ms per frame. Draw each cover
  // once at panel size (nearly transparent, behind everything) while the start screen or main menu
  // is idle, one every few frames, so song select reuses the decoded copies. Paused during the
  // intro video, song select and gameplay.
  const warmQueue = [], warmed = new Set();
  let warmHost = null, warmFrame = 0, warmTick = 0;
  const warmIdle = () => {
    const b = document.body.classList;
    if (b.contains('view-beatmaps') || b.contains('gaming') || document.hidden) return false;
    return document.getElementById('startOverlay')?.classList.contains('active') || document.getElementById('main')?.classList.contains('active');
  };
  function warmStep() {
    warmFrame = 0;
    if (!warmQueue.length) { warmHost?.remove(); warmHost = null; return; }
    if (warmIdle() && ++warmTick % 3 === 0) {
      if (!warmHost) {
        warmHost = Object.assign(document.createElement('div'), { className: 'coverWarm' });
        warmHost.setAttribute('aria-hidden', 'true'); document.body.append(warmHost);
      }
      // Panel art spans the list column plus the 110 px overhang, 80-92 px tall.
      warmHost.style.width = Math.round(list.clientWidth + 88) + 'px';
      warmHost.style.backgroundImage = `url("${warmQueue.shift()}")`;
    }
    warmFrame = requestAnimationFrame(warmStep);
  }
  function warmCover(url) {
    if (!url || warmed.has(url)) return;
    warmed.add(url); warmQueue.push(url);
    if (!warmFrame) warmFrame = requestAnimationFrame(warmStep);
  }
  window.osuLibrary = {
    ready, maps, selectSet,
    sorts: Object.fromEntries(Object.entries(SORTS).map(([k, v]) => [k, v[0]])), get sortMode() { return sortMode; }, setSort,
    setStarRange(min, max) { starMin = Math.max(0, Number(min) || 0); starMax = max >= 10 ? Infinity : Number(max); filter(); },
    async refresh(){const all=await window.osuMapStore.getAllMaps();all.forEach(add);return all;},
    get selection(){const map=maps.get(selectedId);return map?{map,diff:map.difficulties.find(d=>String(d.bid||d.name)===selectedBid)}:null;},
    playSelection() { const map = maps.get(selectedId); const diff = map?.difficulties.find(d => String(d.bid || d.name) === selectedBid); if (diff) launch(map, diff); },
    random() { const visible = [...list.children].filter(node => !node.hidden); if (visible.length) selectSet(visible[Math.floor(Math.random() * visible.length)].dataset.id, null, { center: true }); },
    async restore() {
      await ready;
      let pending;
      try { pending = JSON.parse(sessionStorage.getItem('osu:autoSelectMap') || 'null'); } catch { /* ignore obsolete navigation state */ }
      sessionStorage.removeItem('osu:autoSelectMap');
      const id = pending?.mapId || window.osuMenuAudio?.current?.mapId || selectedId || maps.keys().next().value;
      if (id) selectSet(id, pending?.diffBid, { center: true });
      else list.replaceChildren(element('div', 'libraryEmpty', 'Your starter maps are downloading. You can also Browse or Import your own maps.'));
    }
  };
  document.addEventListener('osu:track-changed',event=>{const id=event.detail.mapId;if(id&&String(id)!==selectedId&&maps.has(String(id))&&window.osuMenuAudio.mode!=='gameplay')selectSet(id,null,{silent:true,center:document.body.classList.contains('view-beatmaps')});});
  document.addEventListener('osu:map-installed', event => {
    list.querySelector('.libraryEmpty')?.remove();
    add(event.detail);
    if (!selectedId && document.body.classList.contains('view-beatmaps')) selectSet(event.detail.id);
  });
  document.querySelector('.searchBox')?.addEventListener('input', event => { query = event.target.value.trim().toLowerCase(); filter(); });
  list.addEventListener('scroll', positionCarousel, { passive: true });
  window.addEventListener('resize',()=>{positionCarousel();if(document.body.classList.contains('view-beatmaps'))document.documentElement.style.setProperty('--selection-info-bottom',document.getElementById('beatmapInfoBox').getBoundingClientRect().bottom+'px');});
  document.addEventListener('keydown', event => {
    if (!document.body.classList.contains('view-beatmaps') || document.body.classList.contains('browse-open') || document.body.classList.contains('skins-open') || document.body.classList.contains('shell-open') || document.body.classList.contains('results-visible') || document.body.classList.contains('gaming') || window.osuApp?.busy) return;
    const search = document.querySelector('#beatmapBrowser .searchBox'), typing = /INPUT|TEXTAREA|SELECT/.test(event.target.tagName);
    if (typing && event.target !== search) return;
    if (!typing && search && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) { search.focus({ preventScroll: true }); return; }
    if (event.key === 'Enter') { event.preventDefault(); window.osuFx?.play('select/confirm-selection'); window.osuLibrary.playSelection(); return; }
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const map = maps.get(selectedId);
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && map) {
      const shown = visibleDifficulties(map); if (!shown.length) return;
      const index = shown.findIndex(d => String(d.bid || d.name) === selectedBid);
      const diff = shown[(index + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length];
      selectDifficulty(map, diff);
    } else {
      const visible = [...list.children].filter(node => !node.hidden);
      const index = visible.findIndex(node => node.dataset.id === selectedId);
      const next = visible[(index + (event.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
      if (next) selectSet(next.dataset.id, null, { center: true });
    }
  });
  window.addEventListener('pagehide', () => { for (const value of urls.values()) { if (value.audio) URL.revokeObjectURL(value.audio); if (value.cover) URL.revokeObjectURL(value.cover); } });
  window.importFiles = async files => {
    const input = files instanceof File ? [files] : Array.from(files || []);
    const button = document.querySelector('.menuBtn.import');
    button.disabled = true;
    let last;
    try {
      for (const file of input) {
        if (!/\.osz$/i.test(file.name)) { window.osuToast('Please select .osz beatmap archives.'); continue; }
        window.osuToast('Importing ' + file.name + '…');
        try { last = await window.osuImportOsz(file); } catch (error) { window.osuToast(error.message, true); }
      }
      if (last) { await window.osuMenu.openSelection(); selectSet(last.id, null, { center: true }); }
    } finally { button.disabled = false; }
  };
})();
