(() => {
  const NAME_KEY = 'osu:username', ID_KEY = 'osu:userId', DEFAULT = 'osuPlayer1';
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const validate = value => {
    const name = String(value || '').trim().replace(/\s+/g, ' ');
    if (name.length < 3) return { error: 'Use at least 3 characters.' };
    if (name.length > 15) return { error: 'Use at most 15 characters.' };
    if (!/^[A-Za-z0-9 _\-\[\]]+$/.test(name)) return { error: 'Only letters, numbers, spaces and - _ [ ] are allowed.' };
    if (/^[ _-]|[ _-]$/.test(name)) return { error: 'The name cannot start or end with a space, - or _.' };
    return { name };
  };

  let id = read(ID_KEY);
  if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join(''); write(ID_KEY, id); }
  let name = validate(read(NAME_KEY)).name || DEFAULT;

  window.osuProfile = {
    get id() { return id; },
    get name() { return name; },
    validate,
    rename(value) {
      const result = validate(value);
      if (result.error) return result;
      name = result.name;
      write(NAME_KEY, name);
      document.dispatchEvent(new CustomEvent('osu:profile-changed', { detail: { name } }));
      return result;
    }
  };
})();
