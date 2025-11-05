export default (function () {
  function syncStream(node) {
    // https://stackoverflow.com/questions/10365335/decodeaudiodata-returning-a-null-error
    var buf8 = new Uint8Array(node.buf);
    buf8.indexOf = Array.prototype.indexOf;
    var i = node.sync,
      b = buf8;
    while (1) {
      node.retry++;
      i = b.indexOf(0xff, i);
      if (i == -1 || b[i + 1] & (0xe0 == 0xe0)) break;
      i++;
    }
    if (i != -1) {
      var tmp = node.buf.slice(i);
      delete node.buf;
      node.buf = null;
      node.buf = tmp;
      node.sync = i;
      return true;
    }
    return false;
  }

  // Heuristic start offset without mp3 tag parsing. Values mirror original logic.
  function predictStartOffset(filename, decodedSampleRate) {
    const ext = (filename || '').toLowerCase().split('.').pop();
    if (ext && ext !== 'mp3') {
      // OGG/WAV: keep the previous fixed offset
      return 19; // ms
    }
    // MP3: approximate based on common sample rates (Xing skip heuristic)
    const sr = decodedSampleRate || 44100;
    if (sr === 32000) return 89 - 1152000 / sr; // ~= 53ms
    if (sr === 44100) return 68 - 1152000 / sr; // ~= 42ms
    if (sr === 48000) return 68 - 1152000 / sr; // ~= 44ms
    return 22; // default fallback
  }

  const audioContext = new AudioContext();
  if (audioContext.state === "suspended") {
    document.body.addEventListener(
      "touchstart",
      (event) => {
        audioContext.resume();
      },
      {
        once: true,
      }
    );
  }

  function OsuAudio(filename, buffer, callback) {
    var self = this;
    this.decoded = null;
    this.source = null;
    this.started = 0;
    this.position = 0;
    this.playing = false;
    this.audio = audioContext;
    this.gain = this.audio.createGain();
    this.gain.connect(this.audio.destination);
    this.playbackRate = 1.0;
  this.posoffset = 0;

    function decode(node) {
      self.audio.decodeAudioData(
        node.buf,
        function (decoded) {
          self.decoded = decoded;
          // Compute heuristic start offset now that we know sampleRate
          let baseOffsetMs = predictStartOffset(filename, decoded.sampleRate);
          const globalOffset = (window && window.game && typeof window.game.globalOffset === 'number') ? window.game.globalOffset : 0;
          self.posoffset = baseOffsetMs + globalOffset;
          console.log("Audio decoded; start offset:", baseOffsetMs, "ms, global:", globalOffset, "ms, total:", self.posoffset, "ms");
          console.log("Song decoded");
          if (typeof callback !== "undefined") {
            callback(self);
          }
        },
        function (err) {
          console.log("Error");
          alert(
            "Audio decode failed. Please report by filing an issue on Github"
          );
          if (syncStream(node)) {
            console.log("Attempting again");
            decode(node);
          }
        }
      );
    }
    decode({ buf: buffer, sync: 0, retry: 0 });

    this.getPosition = function () {
      return this._getPosition() - this.posoffset / 1000;
    };

    this._getPosition = function _getPosition() {
      if (!self.playing) {
        return self.position;
      } else {
        return (
          self.position +
          (self.audio.currentTime - self.started) * self.playbackRate
        );
      }
    };

    this.play = function play(wait = 0) {
      if (self.audio.state === "suspended") {
        console.warn("Audio suspended. Waiting for touchstart.");
        self.audio.resume();
      }
      self.playing = true;
      self.source = self.audio.createBufferSource();
      self.source.playbackRate.value = self.playbackRate;
      self.source.buffer = self.decoded;
      self.source.connect(self.gain);
      self.started = self.audio.currentTime;
      if (wait > 0) {
        self.position = -wait / 1000;
        self.source.start(
          self.audio.currentTime + wait / 1000 / self.playbackRate,
          0
        );
      } else {
        self.source.start(0, self.position);
      }
    };

    // return value true: success
    this.pause = function pause() {
      if (!self.playing || self._getPosition() <= 0) return false;
      self.position +=
        (self.audio.currentTime - self.started) * self.playbackRate;
      self.source.stop();
      self.playing = false;
      return true;
    };
  }

  // ---- Lightweight SFX loader using Web Audio ----
  // Usage: OsuAudio.loadSfx([url1, url2], onProgress?) -> Promise<Record<string,Sfx>>
  // Sfx: { play(): void, volume: number }
  OsuAudio.loadSfx = function(urls, onProgress) {
    urls = urls || [];
    let loaded = 0;
    const total = urls.length;
    const results = Object.create(null);

    function report(u){
      loaded += 1;
      if (typeof onProgress === 'function') {
        try { onProgress(100 * loaded / Math.max(1,total), { url: u }); } catch(_) {}
      }
    }

    function makeSfx(buffer) {
      const gain = audioContext.createGain();
      gain.connect(audioContext.destination);
      let vol = 1;
      Object.defineProperty(gain, '_volume', { value: true });
      return {
        get volume(){ return vol; },
        set volume(v){ vol = Math.max(0, Number(v)||0); gain.gain.value = vol; },
        play(){
          try {
            if (audioContext.state === 'suspended') audioContext.resume();
          } catch(_){}
          const src = audioContext.createBufferSource();
          src.buffer = buffer;
          src.connect(gain);
          src.start(0);
        }
      };
    }

    return Promise.all(urls.map(function(u){
      // fetch + decode
      return fetch(u).then(function(r){ return r.arrayBuffer(); })
        .then(function(ab){ return audioContext.decodeAudioData(ab); })
        .then(function(decoded){ results[u] = makeSfx(decoded); report(u); })
        .catch(function(err){ console.warn('SFX load failed:', u, err); report(u); });
    })).then(function(){ return results; });
  };

  return OsuAudio;
})();
