/* Shared, validated preferences. No framework or account is required. */
(() => {
  const defaults={key1:'KeyZ',key2:'KeyX',key1KeyCode:90,key2KeyCode:88,disableMouseButtons:false,cursorSize:1.15,cursorSensitivity:1,hitSoundVolume:.3,effectVolume:.3,
    skinId:'ordr:FreedomDiveBTMC',beatmapColours:false,sliderBallTint:'skin',snakingSliders:true,cursorTrail:'high',storyboard:false,video:false,backgroundDim:.85,keyOverlay:true,hardwareCursor:true};
  const storageKey='osu:settings';
  const clamp=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Number(value))):fallback;
  function validate(input={}){
    const next={...defaults};
    for(const n of [1,2])if(typeof input['key'+n]==='string' && /^[A-Za-z][A-Za-z0-9]{0,24}$/.test(input['key'+n]) && !['Escape','Tab','MetaLeft','MetaRight','ControlLeft','ControlRight','AltLeft','AltRight'].includes(input['key'+n])){
      next['key'+n]=input['key'+n];next['key'+n+'KeyCode']=Math.round(clamp(input['key'+n+'KeyCode'],1,255,defaults['key'+n+'KeyCode']));
    }
    if(next.key1===next.key2 || next.key1KeyCode===next.key2KeyCode){next.key1=defaults.key1;next.key2=defaults.key2;next.key1KeyCode=90;next.key2KeyCode=88;}
    next.disableMouseButtons=input.disableMouseButtons===true;
    next.cursorSize=clamp(input.cursorSize,.5,2,defaults.cursorSize);
    next.cursorSensitivity=clamp(input.cursorSensitivity,.4,3,defaults.cursorSensitivity);
    next.hitSoundVolume=clamp(input.hitSoundVolume,0,1,defaults.hitSoundVolume);
    next.effectVolume=clamp(input.effectVolume,0,1,defaults.effectVolume);
    // 'default' was the old built-in skin; FREEDOM DiVE (BTMC) replaced it as the default.
    if(typeof input.skinId==='string'&&input.skinId!=='default'&&/^[\w.:-]{1,120}$/.test(input.skinId))next.skinId=input.skinId;
    for(const key of ['beatmapColours','snakingSliders','storyboard','video','keyOverlay','hardwareCursor'])if(typeof input[key]==='boolean')next[key]=input[key];
    if(['skin','on','off'].includes(input.sliderBallTint))next.sliderBallTint=input.sliderBallTint;
    if(['off','low','high'].includes(input.cursorTrail))next.cursorTrail=input.cursorTrail;
    next.backgroundDim=clamp(input.backgroundDim,0,1,defaults.backgroundDim);
    return next;
  }
  let state=validate();
  try{state=validate(JSON.parse(localStorage.getItem(storageKey)||'{}'));}catch{}
  function applyAudio(){
    globalThis.document?.querySelectorAll?.('audio[id^="sfx"]').forEach(sound=>{sound.volume=state.effectVolume;});
    const game=window.game;
    if(!game)return;
    game.hitSoundVolume=state.hitSoundVolume;game.effectVolume=state.effectVolume;game.backgroundDimRate=state.backgroundDim;game.keyOverlay=state.keyOverlay;game.hardwareCursor=state.hardwareCursor;
    if(game.sampleComboBreak)game.sampleComboBreak.volume=state.effectVolume;
    for(const item of game.scene?.storyboard?.sources||[])item.gain.gain.value=item.sample.volume*state.effectVolume;
  }
  window.osuSettings={get value(){return {...state};},update(patch){
    state=validate({...state,...patch});
    applyAudio();
    try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}
    window.dispatchEvent(new CustomEvent('osu:settings-changed',{detail:{...state}}));return {...state};
  },reset(){return this.update({...defaults,skinId:state.skinId});},applyToGame(game){
    Object.assign(game,{K1code:state.key1,K2code:state.key2,K1keycode:state.key1KeyCode,K2keycode:state.key2KeyCode,allowMouseButton:!state.disableMouseButtons,cursorSize:state.cursorSize,cursorSensitivity:state.cursorSensitivity,hitSoundVolume:state.hitSoundVolume,effectVolume:state.effectVolume,skinId:state.skinId,beatmapColours:state.beatmapColours,sliderBallTint:state.sliderBallTint,snakingSliders:state.snakingSliders,cursorTrail:state.cursorTrail,storyboardEnabled:state.storyboard,videoEnabled:state.video,backgroundDimRate:state.backgroundDim,keyOverlay:state.keyOverlay,hardwareCursor:state.hardwareCursor});
  }};
  applyAudio();
})();
