/* Settings > Skin: current skin, browse/import/delete, and a live preview strip
 * drawn with the same skin engine and slider renderer as gameplay. */
(() => {
  const select = document.getElementById('skinSelect');
  if (!select) return;
  const preview = document.getElementById('skinPreview');
  const deleteButton = document.getElementById('skinDelete');
  const fileInput = document.getElementById('skinFile');
  const NS = 'http://www.w3.org/2000/svg';
  let armed = 0, previewToken = 0, sliderModule = null;
  // Catalogue entries often list the author as "Unknown"; show no author then.
  const author = name => name && !/^unknown$/i.test(String(name).trim()) ? String(name).trim() : '';

  async function fillSelect() {
    const list = await window.osuSkins.list().catch(() => []);
    const current = window.osuSettings.value.skinId;
    const options = list.map(skin => new Option(skin.name + (author(skin.author) ? ` — ${author(skin.author)}` : ''), skin.id));
    if (!options.length) { const waiting = new Option('Downloading FREEDOM DiVE (BTMC)…', ''); waiting.disabled = true; options.push(waiting); }
    select.replaceChildren(...options);
    select.value = list.some(skin => skin.id === current) ? current : (list[0]?.id || '');
    deleteButton.disabled = !select.value || select.value === window.osuSkins.DEFAULT_ID;
    deleteButton.title = select.value === window.osuSkins.DEFAULT_ID ? 'The default skin cannot be deleted' : '';
  }

  async function renderPreview() {
    const token = ++previewToken;
    const skin = await window.osuSkin.ensure();
    sliderModule ||= await import('../game/slider-renderer.js').then(module => module.default).catch(() => null);
    if (token !== previewToken) return;
    const colours = window.osuSkin.comboColours(null, skin.ini.combo, false);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 400 120');
    const r = 26, unit = (2 * r) / 128;
    const image = (tex, x, y, scale = 1) => {
      if (!tex || tex.empty || !tex.url) return;
      const node = document.createElementNS(NS, 'image');
      const w = tex.w * unit * scale, h = tex.h * unit * scale;
      node.setAttribute('href', tex.url); node.setAttribute('width', w); node.setAttribute('height', h);
      node.setAttribute('x', x - w / 2); node.setAttribute('y', y - h / 2); node.setAttribute('preserveAspectRatio', 'none');
      svg.append(node);
    };
    const [circle, overlay, approach, start, ball] = await Promise.all(['hitcircle', 'hitcircleoverlay', 'approachcircle', 'sliderstartcircle', 'sliderb'].map(name => skin.texture(name, { animated: name !== 'hitcircle' && name !== 'approachcircle' })));
    const digits = await Promise.all([1, 2, 3].map(d => skin.numberTexture(d)));
    if (token !== previewToken) return;
    // Slider in combo colour 1, then circles 1-3 in their combo colours.
    if (sliderModule) {
      const points = Array.from({ length: 24 }, (_, i) => ({ x: 34 + i * 4.2, y: 76 - Math.sin(i / 23 * Math.PI) * 30 }));
      const mesh = new sliderModule({ curve: points }, r, { track: skin.ini.sliderTrack || colours[0], border: skin.ini.sliderBorder || [255, 255, 255] }, svg);
      mesh.alpha = 1;
      image(await skin.tinted(skin.has('sliderstartcircle') ? start : circle, colours[0]), 34, 76);
      image(overlay, 34, 76);
      image(await skin.tinted(ball, colours[0]), points[15].x, points[15].y);
    }
    for (let i = 0; i < 3; i++) {
      const x = 200 + i * 72, y = 60, rgb = colours[(i + 1) % colours.length];
      image(await skin.tinted(circle, rgb), x, y);
      if (!skin.ini.overlayAboveNumber) image(overlay, x, y);
      image(digits[i] && { ...digits[i], w: digits[i].w * (skin.builtin ? 1 : .8), h: digits[i].h * (skin.builtin ? 1 : .8) }, x, y);
      if (skin.ini.overlayAboveNumber) image(overlay, x, y);
      if (i === 2) image(await skin.tinted(approach, rgb), x, y, 1.45);
    }
    if (token !== previewToken) return;
    const label = document.createElement('span');
    label.className = 'skinPreviewName';
    label.textContent = skin.builtin ? 'Loading skin…' : `${skin.name}${author(skin.author) ? ' by ' + author(skin.author) : ''}`;
    preview.replaceChildren(svg, label);
    const cursor = await skin.texture('cursor');
    const cursorPreview = document.querySelector('.cursorPreview img');
    if (cursorPreview && cursor?.url) cursorPreview.src = cursor.url;
  }

  // Called on every settings change (including range drags): keep it to the list.
  function render() { fillSelect(); }

  select.onchange = async () => {
    await window.osuSkins.use(select.value);
    window.osuToast?.(`${select.selectedOptions[0]?.textContent.split(' — ')[0]} is now your skin.`);
  };
  document.getElementById('skinBrowse').onclick = () => { window.osuShell?.close?.(); window.osuSkinBrowser?.open(); };
  document.getElementById('skinImport').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const meta = await window.osuSkins.importFile(file);
      await window.osuSkins.use(meta.id);
      window.osuToast?.(`${meta.name} was imported and is now your skin.`);
    } catch (error) { window.osuToast?.(error.message, true); }
  };
  // Two-step delete: the first click arms the button for a few seconds.
  deleteButton.onclick = async () => {
    const id = select.value;
    if (!id || id === window.osuSkins.DEFAULT_ID) return;
    if (!armed) {
      deleteButton.textContent = 'Click again to delete';
      armed = setTimeout(() => { armed = 0; deleteButton.textContent = 'Delete skin'; }, 3000);
      return;
    }
    clearTimeout(armed); armed = 0; deleteButton.textContent = 'Delete skin';
    const name = select.selectedOptions[0]?.textContent.split(' — ')[0];
    await window.osuSkins.remove(id);
    window.osuToast?.(`${name} was deleted.`);
  };

  document.addEventListener('osu:skins-changed', render);
  window.addEventListener('osu:skin-changed', () => { if (document.getElementById('settingsPanel')?.hidden === false) renderPreview(); });
  // Draw the preview when the settings panel opens (it is hidden until then).
  new MutationObserver(() => { if (document.getElementById('settingsPanel')?.hidden === false) renderPreview(); })
    .observe(document.getElementById('settingsPanel'), { attributes: true, attributeFilter: ['hidden'] });
  window.osuSkinSettings = { render };
  fillSelect();
})();
