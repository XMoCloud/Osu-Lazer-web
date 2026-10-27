(() => {
  const audio = document.getElementById('bgm');
  const tracks = new Map();
  const preview = new Audio();
  preview.crossOrigin = 'anonymous'; preview.preload = 'none';
  const defaultTrack = {src:'hitsounds/Trinagles.mp3',artist:'cYsmix',title:'Triangles',cover:'assets/background.png',previewTime:0,timingPoints:[{offset:15,beatLength:375,meter:4}]};
  let context, analyser, masterGain, mainGain, previewGain, seekHandler;
  let trackGeneration=0, previewGeneration=0, current=null, previewId=null, previewTrack=null, previousPlaying=false, shuffle=false;
  function connect() {
    if (context) { context.resume().catch(()=>{}); return; }
    context = new (window.AudioContext || window.webkitAudioContext)();
    analyser = context.createAnalyser();
    // lazer's BassAmplitudeProcessor uses FFT512 and raw linear magnitudes.
    analyser.fftSize=512; analyser.smoothingTimeConstant=0;
    mainGain=context.createGain(); previewGain=context.createGain(); masterGain=context.createGain();
    mainGain.gain.value=1; previewGain.gain.value=0; masterGain.gain.value=window.osuVolume?.value ?? .38;
    context.createMediaElementSource(audio).connect(mainGain);
    context.createMediaElementSource(preview).connect(previewGain);
    mainGain.connect(analyser); previewGain.connect(analyser);
    analyser.connect(masterGain); masterGain.connect(context.destination);
    context.resume().catch(()=>{});
  }
  function ramp(gain,target,duration=.12) {
    if (!gain || !context) return;
    const now=context.currentTime;
    if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now);
    else { gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value,now); }
    gain.gain.linearRampToValueAtTime(target,now+duration);
  }
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function playbackState() {
    const button=document.getElementById('ctrlToggle');
    button?.classList.toggle('paused',audio.paused);
    button?.setAttribute('aria-label',audio.paused?'Play music':'Pause music');
  }
  async function playTrack(track,{seek=true}={}) {
    if (!track?.src) return;
    connect(); stopPreview(false);
    const token=++trackGeneration;
    ramp(mainGain,0,.15);
    if (current) await delay(155);
    if (token!==trackGeneration) return;
    audio.pause(); current=track;
    if (seekHandler) audio.removeEventListener('loadedmetadata',seekHandler);
    const seekTime=seek?Math.max(0,track.previewTime||0):0;
    seekHandler=()=>{ if (token===trackGeneration && seekTime>0 && seekTime<audio.duration) audio.currentTime=seekTime; };
    audio.addEventListener('loadedmetadata',seekHandler,{once:true});
    audio.src=track.src;
    document.dispatchEvent(new CustomEvent('osu:track-changed',{detail:track}));
    try { await audio.play(); if (token===trackGeneration) ramp(mainGain,1,.22); }
    catch(error) { if (!['AbortError','NotAllowedError'].includes(error.name)) window.osuToast?.('This audio preview could not be played.'); }
  }
  function stopPreview(resume=true) {
    ++previewGeneration;
    if (!previewId) return;
    const oldId=previewId; previewId=null; previewTrack=null;
    ramp(previewGain,0,.1);
    setTimeout(()=>{ if (!previewId) { preview.pause(); preview.removeAttribute('src'); preview.load(); } },110);
    if (resume && previousPlaying) audio.play().then(()=>ramp(mainGain,1,.15)).catch(()=>{});
    document.dispatchEvent(new CustomEvent('osu:preview-changed',{detail:{id:oldId,playing:false}}));
  }
  async function playPreview(set) {
    connect();
    if (previewId===set.id) { stopPreview(); return; }
    const token=++previewGeneration; ++trackGeneration;
    if (!previewId) previousPlaying=!audio.paused;
    if (previewId) document.dispatchEvent(new CustomEvent('osu:preview-changed',{detail:{id:previewId,playing:false}}));
    ramp(mainGain,0,.1); ramp(previewGain,0,.07);
    await delay(105);
    if (token!==previewGeneration) return;
    audio.pause(); preview.pause(); previewId=set.id;
    // Previews have their own playback clock and must not borrow the paused menu track's tempo.
    previewTrack={...set,timingPoints:set.bpm?[{offset:0,beatLength:60000/set.bpm,meter:4}]:[],effectPoints:[]};
    preview.src=set.preview_url;
    try {
      await preview.play(); if (token!==previewGeneration) return;
      ramp(previewGain,1,.15);
      document.dispatchEvent(new CustomEvent('osu:preview-changed',{detail:{id:set.id,playing:true}}));
    } catch(error) { if (token===previewGeneration) { stopPreview(); window.osuToast?.('The song preview is unavailable. You can still download the map.'); } }
  }
  function next(direction) {
    const all=[...tracks.values()]; if (!all.length) return;
    const index=all.findIndex(track=>track.src===current?.src);
    const nextIndex=shuffle && all.length>1 ? (index+1+Math.floor(Math.random()*(all.length-1)))%all.length : (index+direction+all.length)%all.length;
    playTrack(all[nextIndex]);
  }
  preview.addEventListener('ended',()=>stopPreview());
  audio.addEventListener('play',playbackState); audio.addEventListener('pause',playbackState);
  audio.addEventListener('ended',()=>next(1));
  window.addEventListener('osu:volume-changed',event=>ramp(masterGain,event.detail.value,.04));
  window.osuMenuAudio={
    audio,connect,playTrack,playPreview,stopPreview,next,defaultTrack,
    registerTrack(id,track){ tracks.set(String(id),track); },
    toggle(){
      const token=++trackGeneration; connect(); stopPreview(false);
      if (audio.paused) audio.play().then(()=>ramp(mainGain,1)).catch(()=>{});
      else { ramp(mainGain,0,.08); setTimeout(()=>{ if (token===trackGeneration) audio.pause(); },85); }
    },
    get shuffle(){return shuffle;},set shuffle(value){shuffle=Boolean(value);},
    get analyser(){return analyser;},get context(){return context;},get current(){return previewId?previewTrack:current;},
    get clock(){return previewId?preview.currentTime:audio.currentTime;},
    get playing(){return previewId?!preview.paused:!audio.paused;}
  };
  tracks.set('menu',defaultTrack);
  window.addEventListener('pagehide',()=>{ ++trackGeneration; ++previewGeneration; audio.pause(); preview.pause(); context?.close(); });
})();
