/* Menu motion adapted from wosu! OsuLogo/MenuButton (MIT), rendered with DOM/SVG. */
(() => {
  const audio=window.osuMenuAudio,motion=window.osuMotion;
  const intro=document.getElementById('intro'),start=document.getElementById('startOverlay'),main=document.getElementById('main'),logo=document.getElementById('logo'),visual=document.getElementById('logoVisual'),strip=document.getElementById('menuStrip'),top=document.getElementById('topBar');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let revealed=false,menuOpen=false,selecting=false,suspended=false,frameId=0,previous=0,width=innerWidth,height=innerHeight,logoWidth=500,amplitudeScale=1;
  const pose={size:1,x:0,y:0,rotation:0},fx={hover:1,press:1};
  const samples={sfxHover:'menu/button-hover',sfxOpen:'menu/osu-logo-select',sfxBack:'menu/back-to-logo',sfxPlayClick:'menu/button-play-select',sfxSeeya:'menu/seeya'};
  const sfx=(id,options)=>window.osuFx?.play(samples[id],options);
  const iconSVG={
    play:'<circle cx="12" cy="12" r="9.3"/><text x="12" y="13.7" text-anchor="middle" font-size="4.7" font-weight="700" letter-spacing="-.2" fill="currentColor" stroke="none" font-family="Quicksand,sans-serif">lazer!</text>',
    import:'<path d="M12 3v11m-4-4 4 4 4-4M3 15v6h18v-6M3 16h4l2 3h6l2-3h4"/>',
    browse:'<rect x="4" y="3" width="14" height="14" rx="1.6"/><path d="M7.5 20.5h12.5a.5.5 0 0 0 .5-.5V7.5"/><path d="M12.2 12.8V7.2l2.8 1"/><circle cx="10.6" cy="12.8" r="1.6"/>',
    exit:'<circle cx="12" cy="12" r="9"/><path d="m8 8 8 8m-8 0 8-8"/>',
    beatmaps:'<rect x="4" y="3" width="14" height="14" rx="1.6"/><path d="M7.5 20.5h12.5a.5.5 0 0 0 .5-.5V7.5"/><path d="M12.2 12.8V7.2l2.8 1"/><circle cx="10.6" cy="12.8" r="1.6"/>',
    skins:'<path d="M14.5 3.5 20.5 9.5 11 19H5v-6zM12.5 5.5l6 6M5 19l-2 2"/>',
    solo:'<circle cx="12" cy="7.5" r="3.6"/><path d="M5 20.5c0-4 3.1-7 7-7s7 3 7 7"/>',
    multi:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9M12 3C9.4 5.6 8.2 8.6 8.2 12s1.2 6.4 3.8 9"/>'
  };
  const SUB={solo:'play',multi:'play',beatmaps:'browse',skins:'browse'};
  const buttons=[...document.querySelectorAll('.menuBtn'),document.getElementById('menuSettings'),document.getElementById('menuBack')].map(node=>{
    const role=[...node.classList].find(name=>iconSVG[name]);
    if(role){const old=node.querySelector('.menuIcon');old.outerHTML='<svg class="menuIcon" viewBox="0 0 24 24" aria-hidden="true">'+iconSVG[role]+'</svg>';}
    const glyph=node.querySelector('svg'),holder=document.createElement('span');holder.className='menuGlyph';glyph.replaceWith(holder);holder.append(glyph);
    const sub=node.id==='menuBack'?'any':SUB[role]||null;
    return{node,holder,settings:node.classList.contains('menuSettings'),sub,state:'contracted',width:0,alpha:0,scaleX:1,scaleY:1,y:0,rotation:0,flash:0,hovered:false,rightward:false,token:0};
  });
  let menuState='initial';
  const tween=(target,props,duration,ease='OutQuint',delay=0)=>motion.tween(target,props,reduced.matches?1:duration,ease,reduced.matches?0:delay);
  function measure(){width=innerWidth;height=innerHeight;logoWidth=visual.offsetWidth;if(revealed)position();}
  function position(initial=false){
    const menuScale=width<=600?.46:.47,menuShift=Math.min(310,width*.16);
    const target=selecting?{size:.34,x:width/2-logoWidth*.34*.35,y:height/2-logoWidth*.34*.4}:menuOpen?{size:menuScale,x:-menuShift,y:28}:{size:1,x:0,y:0};
    tween(pose,target,initial?1500:selecting?700:menuOpen?200:800,initial?'OutElastic':selecting?'OutQuint':menuOpen?'In':'OutExpo');
  }
  function frame(now){
    frameId=0;if(document.hidden||!revealed||suspended)return;
    const dt=Math.min(.04,(now-(previous||now))/1000);previous=now;motion.update(now);
    const beat=window.osuVisualizer.update(now,dt),peak=window.osuVisualizer.peak||0;
    amplitudeScale+=(1-Math.max(0,peak-.4)*.06-amplitudeScale)*(1-Math.exp(-dt/.06));
    const scale=pose.size*fx.hover*fx.press*amplitudeScale*(1-.02*beat);
    visual.style.transform=`translate(-50%, -50%) translate(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px) rotate(${pose.rotation.toFixed(3)}deg) scale(${scale.toFixed(4)})`;
    const centre=width/2+pose.x,facadeHalf=logoWidth*pose.size*.4*fx.hover*fx.press;
    strip.style.setProperty('--menu-start',Math.round(centre+facadeHalf)+'px');
    const baseWidth=width<=600?width*.18:Math.min(187,Math.max(90,width*.0975));
    for(const button of buttons){
      if(button.settings){const content=Math.max(1,150*button.width);button.node.style.setProperty('--settings-content-width',content+'px');button.node.style.setProperty('--settings-start',(centre-facadeHalf-content)+'px');button.node.style.setProperty('--settings-width',(facadeHalf*2+content)+'px');}
      else button.node.style.width=Math.max(0,baseWidth*button.width)+'px';
      // Content fades in once the slab is half open; exploded/contracted buttons fade out.
      // Padding shrinks with the slab so a collapsing button never leaves a gap by the logo.
      button.node.style.setProperty('--slab-scale',Math.min(1,Math.max(0,button.width)).toFixed(3));
      button.node.style.setProperty('--content-alpha',Math.min(1,Math.max(0,(button.width-.5)/.3)).toFixed(3));
      button.node.style.opacity=button.alpha.toFixed(3);
      // Fully hidden buttons leave the layout: a zero-width slab still keeps its padding,
      // which would push the next button away from the logo.
      button.node.style.display=button.alpha<.002&&button.state!=='expanded'?'none':'';
      button.holder.style.transform=`translateY(${button.y.toFixed(2)}px) rotate(${button.rotation.toFixed(2)}deg) scale(${button.scaleX.toFixed(4)},${button.scaleY.toFixed(4)})`;
      button.node.style.setProperty('--button-flash',button.flash.toFixed(3));
    }
    frameId=requestAnimationFrame(frame);
  }
  function loop(){if(!frameId&&revealed&&!suspended&&!document.hidden){previous=0;frameId=requestAnimationFrame(frame);}}
  const inSubMenu=()=>menuState==='play'||menuState==='browse';
  function stateFor(button,state){
    if(state==='initial')return'contracted';
    if(button.sub)return button.sub===state||(button.sub==='any'&&state!=='top')?'expanded':'contracted';
    return state==='top'?'expanded':'exploded';
  }
  /* MenuButton.SetState (wosu/lazer): expand 500 ms OutExpo; contract 500 ms OutExpo + fade;
   * explode to double width in 200 ms OutExpo while fading out in 150 ms. */
  function setButtonState(button,next,delay){
    if(button.state===next)return;
    button.state=next;button.hovered=false;++button.token;
    button.node.inert=next!=='expanded';button.node.tabIndex=next==='expanded'?0:-1;
    tween(button,{y:0,rotation:0,scaleX:1,scaleY:1},300,'Out',delay);
    if(next==='expanded'){tween(button,{width:1},500,'OutExpo',delay);tween(button,{alpha:1},83,'None',delay);}
    else if(next==='contracted'){tween(button,{width:0},500,'OutExpo',delay);tween(button,{alpha:0},500,'None',delay);}
    else{tween(button,{width:2},200,'OutExpo',delay);tween(button,{alpha:0},150,'None',delay);}
  }
  function setState(state){
    if(state===menuState&&state!=='initial')return;
    const from=menuState;menuState=state;
    const open=state!=='initial';menuOpen=open;
    strip.classList.toggle('open',open);strip.inert=!open;document.body.classList.toggle('menu-open',open);top.classList.toggle('active',open||selecting);
    const delay=from==='initial'?150:0;
    for(const button of buttons)setButtonState(button,stateFor(button,state),delay);
    if(from!=='top'&&from!=='initial'&&state==='top')sfx('sfxBack');
    position();loop();
  }
  const setMenu=open=>setState(open?'top':'initial');
  function reveal(){
    if(revealed){loop();return;}revealed=true;window.osuIntro.stop();intro.hidden=true;start.classList.remove('active');main.classList.add('active');measure();pose.size=.85;position(true);loop();document.dispatchEvent(new CustomEvent('osu:menu-ready'));
    // IntroTriangles GameWideFlash: additive white 1 -> 0 over 1000 ms (Easing.Out) as the menu appears.
    const flash=document.getElementById('whiteFade');
    if(flash&&!reduced.matches)flash.animate([{opacity:1},{opacity:0}],{duration:1000,easing:window.osuFx?.ease('Out')||'ease-out'});
  }
  async function openSelection(){
    reveal();audio.setMode('selection');window.osuBrowse?.close();selecting=true;setMenu(false);document.getElementById('beatmapBrowser').hidden=false;document.body.classList.add('view-beatmaps');top.classList.add('active');
    await window.osuLibrary.ready;await window.osuLibrary.restore();void window.osuTransitions.selection(true);window.osuFocus(document.querySelector('#beatmapBrowser .searchBox'));loop();
  }
  let pickResolve=null;
  const playLabel=document.querySelector('#localPlay > span:last-child');
  function pickBeatmap(){
    return new Promise(resolve=>{
      pickResolve=resolve;playLabel.innerHTML='Select <kbd>Enter</kbd>';document.body.classList.add('picking-beatmap');
      void openSelection();
    });
  }
  function finishPick(result){
    const done=pickResolve;if(!done)return;pickResolve=null;
    playLabel.innerHTML='Play <kbd>Enter</kbd>';document.body.classList.remove('picking-beatmap');
    selecting=false;document.body.classList.remove('view-beatmaps');document.getElementById('beatmapBrowser').hidden=true;window.osuTransitions.clear();top.classList.remove('active');
    done(result);
  }
  function leaveSelection(){if(pickResolve){window.osuFx?.play('ui/screen-back');finishPick(null);return;}audio.setMode('menu');selecting=false;document.body.classList.remove('view-beatmaps');document.getElementById('beatmapBrowser').hidden=true;window.osuTransitions.clear();setState('play');window.osuFx?.play('ui/screen-back');}
  let starting=false;
  // Decode the main-menu sounds as soon as audio is allowed, so the first hover/click is instant.
  const warmSounds=()=>['menu/button-hover','menu/button-default-select','menu/button-play-select','menu/osu-logo-select','menu/osu-logo-swoosh','menu/back-to-logo','ui/wave-pop-in','ui/default-hover','ui/default-select','ui/toolbar-hover','ui/toolbar-select','ui/screen-back','menu/seeya'].forEach(name=>window.osuFx?.load(name));
  function prewarm(){if(revealed)return;main.classList.add('active');measure();for(const img of main.querySelectorAll('img'))img.decode?.().catch(()=>{});}
  async function begin(){if(starting)return;starting=true;window.osuLandscape();audio.connect();warmSounds();await audio.playTrack(audio.defaultTrack,{seek:false,reason:'intro'});start.classList.remove('active');if(!revealed)window.osuIntro.play({onPrewarm:prewarm,onEnd:reveal});}
  window.osuMenu={openSelection,leaveSelection,reveal,setState,pickBeatmap,finishPick,get picking(){return Boolean(pickResolve);},get selecting(){return selecting;},
    suspend(){suspended=true;cancelAnimationFrame(frameId);frameId=0;fx.hover=fx.press=1;motion.finish(fx);fx.hover=fx.press=1;for(const button of buttons){button.hovered=false;++button.token;}},
    resume(){suspended=false;window.osuVisualizer.reset();measure();loop();}
  };
  if(window.osuTouch())start.querySelector('.startText').textContent='tap anywhere to start';
  start.classList.add('active');start.addEventListener('click',begin,{once:true});start.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')begin();});
  logo.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse'&&!selecting)tween(fx,{hover:1.1},500,'OutElastic');});
  logo.addEventListener('pointerleave',()=>{tween(fx,{hover:1},500,'OutElastic');tween(fx,{press:1},500,'OutElastic');});
  logo.addEventListener('pointerdown',event=>{event.preventDefault();tween(fx,{press:.9},1000,'Out');});
  window.addEventListener('pointerup',()=>tween(fx,{press:1},500,'OutElastic'));
  logo.addEventListener('click',()=>{
    audio.connect();if(selecting){window.osuFx?.play('select/confirm-selection');return window.osuLibrary.playSelection();}
    // OsuLogo action per state: Initial -> TopLevel, TopLevel -> Play.
    if(!menuOpen){setMenu(true);sfx('sfxOpen');window.osuFx?.play('menu/osu-logo-swoosh');}
    else if(menuState==='browse')document.querySelector('.menuBtn.beatmaps').click();
    else if(menuState==='play')document.querySelector('.menuBtn.solo').click();
    else document.querySelector('.menuBtn.play').click();
  });
  logo.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();logo.click();}});
  for(const button of buttons){
    button.node.addEventListener('pointerenter',event=>{
      if(event.pointerType!=='mouse'||!menuOpen||button.state!=='expanded')return;button.hovered=true;++button.token;sfx('sfxHover',{variance:.02});
      const beat=window.osuVisualizer.beatAt(audio.current?.timingPoints||[],audio.clock*1000);const until=beat?beat.length-(audio.clock*1000-beat.time):300;
      tween(button,{width:1.5},500,'OutElastic');tween(button,{rotation:button.rightward?-8:8},until,'InOutSine');tween(button,{scaleX:1.2,scaleY:1.08},until,'Out');
    });
    button.node.addEventListener('pointerleave',()=>{if(!button.hovered)return;button.hovered=false;++button.token;tween(button,{rotation:0,y:0},500,'Out');tween(button,{scaleX:1,scaleY:1},200,'Out');if(menuOpen&&button.state==='expanded')tween(button,{width:1},500,'OutElastic');});
    button.node.addEventListener('pointerdown',()=>tween(button,{flash:.1},1000));
    button.node.addEventListener('click',()=>{if(!button.node.classList.contains('play')&&button.node.id!=='menuBack')window.osuFx?.play(button.settings||button.node.classList.contains('exit')?'ui/button-select':'menu/button-default-select');button.flash=.9;tween(button,{flash:0},800,'OutExpo');});
  }
  document.addEventListener('osu:beat',event=>{
    if(suspended||reduced.matches)return;
    const {length,amplitude,kiai}=event.detail;
    {const ripple=document.getElementById('logoBeatRipple');ripple.getAnimations().forEach(a=>a.cancel());ripple.animate([{opacity:.15*amplitude,transform:'scale(1)'},{opacity:0,transform:`scale(${1+.04*amplitude})`}],{duration:length,easing:window.osuFx?.ease('OutQuint')||'ease-out'});}
    for(const button of buttons)if(button.hovered&&menuOpen){
      const token=++button.token,duration=length/2;button.rightward=!button.rightward;
      tween(button,{rotation:button.rightward?8:-8},length,'InOutSine');tween(button,{y:-10,scaleX:1.2,scaleY:1.2},duration,'Out');
      setTimeout(()=>{if(button.token===token&&button.hovered)tween(button,{y:0,scaleX:1.2,scaleY:1.08},duration,'In');},duration);
    }
  });
  document.querySelector('.menuBtn.play').onclick=()=>{sfx('sfxPlayClick');setState('play');};
  document.querySelector('.menuBtn.solo').onclick=()=>void openSelection();
  document.querySelector('.menuBtn.multi').onclick=()=>window.osuMultiplayerScreen.open();
  const picker=document.getElementById('importPicker');document.querySelector('.menuBtn.import').onclick=()=>picker.click();picker.onchange=()=>{if(picker.files.length)window.importFiles(picker.files);picker.value='';};
  document.querySelector('.menuBtn.browse').onclick=()=>setState('browse');
  document.querySelector('.menuBtn.beatmaps').onclick=()=>window.osuBrowse.open();
  document.querySelector('.menuBtn.skins').onclick=()=>window.osuSkinBrowser?.open();
  document.getElementById('menuBack').onclick=()=>setState('top');
  let exiting=false,outro=[];
  function exitGame(){
    if(exiting)return;exiting=true;
    window.osuMusicPlayer.close();window.osuShell?.close();window.osuBrowse?.close();window.osuSkinBrowser?.close?.();
    audio.outro();sfx('sfxSeeya');
    document.body.classList.add('exiting');main.inert=true;
    menuState='initial';menuOpen=false;strip.classList.remove('open');strip.inert=true;document.body.classList.remove('menu-open');top.classList.remove('active');
    for(const button of buttons)setButtonState(button,'contracted',0);
    tween(pose,{size:1,x:0,y:0},350,'OutQuint');tween(pose,{rotation:20},4500,'None',350);
    outro=[visual.animate([{opacity:1},{opacity:0}],{duration:3000,delay:350,fill:'forwards'}),main.animate([{opacity:1},{opacity:.01}],{duration:3000,fill:'forwards'})];
    loop();
    setTimeout(()=>{try{window.close();}catch{}setTimeout(()=>{if(!window.closed)cancelExit();},100);},3000);
  }
  function cancelExit(){
    exiting=false;for(const animation of outro)animation.cancel();outro=[];
    motion.finish(pose);pose.rotation=0;document.body.classList.remove('exiting');main.inert=false;
    audio.cancelOutro();setMenu(true);
    window.osuToast('Your browser prevented this tab from closing. You can close it manually.');
  }
  document.querySelector('.menuBtn.exit').onclick=exitGame;
  document.querySelector('.backButton').onclick=leaveSelection;
  document.getElementById('localRandom').onclick=()=>window.osuLibrary.random();document.getElementById('localBrowse').onclick=()=>window.osuBrowse.open();document.getElementById('localPlay').onclick=()=>window.osuLibrary.playSelection();
  for(const[id,icon]of[['localRandom','shuffle'],['localBrowse','folder'],['localPlay','play']])document.getElementById(id).querySelector('.actionIcon').innerHTML=window.osuIcons[icon];
  document.getElementById('ctrlPrev').onclick=()=>audio.next(-1);document.getElementById('ctrlNext').onclick=()=>audio.next(1);document.getElementById('ctrlToggle').onclick=()=>audio.toggle();
  document.getElementById('menuHome').onclick=()=>{window.osuMusicPlayer.close();window.osuShell?.close();window.osuBrowse?.close();if(window.osuApp?.busy){void window.osuApp.quit();return;}if(window.osuMultiplayerScreen?.visible){window.osuMultiplayerScreen.home();return;}if(selecting)leaveSelection();else if(inSubMenu())setState('top');else setMenu(!menuOpen);};
  document.addEventListener('keydown',event=>{if(event.key!=='Escape'||exiting||window.osuApp?.busy||document.body.classList.contains('browse-open')||document.body.classList.contains('skins-open')||document.body.classList.contains('shell-open')||document.body.classList.contains('gaming')||document.body.classList.contains('view-multiplayer'))return;if(!revealed){if(starting)reveal();return;}if(selecting)leaveSelection();else if(inSubMenu())setState('top');else setMenu(!menuOpen);});
  document.addEventListener('visibilitychange',()=>{document.body.classList.toggle('page-hidden',document.hidden);if(document.hidden){cancelAnimationFrame(frameId);frameId=0;}else loop();});
  window.addEventListener('pageshow',()=>{frameId=0;loop();});window.addEventListener('resize',measure);
  document.getElementById('toolbarListing')?.addEventListener('click',()=>window.osuBrowse.open());
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(frameId);frameId=0;});
})();
