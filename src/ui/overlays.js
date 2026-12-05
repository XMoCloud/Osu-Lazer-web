/* Lazer-style settings, notification history and top-right toast tray. */
(() => {
  const svg=body=>`<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const gearPoints=[];
  for(let tooth=0;tooth<8;tooth++)for(const [angle,radius] of [[-16,8],[-10,10],[10,10],[16,8]]){
    const rad=(tooth*45+angle)*Math.PI/180;gearPoints.push(`${(12+Math.cos(rad)*radius).toFixed(2)},${(12+Math.sin(rad)*radius).toFixed(2)}`);
  }
  const icons={settings:svg(`<path d="M${gearPoints.join('L')}Z"/><circle cx="12" cy="12" r="3.4"/>`),bell:svg('<path d="M5 10a7 7 0 0 1 14 0c0 7 3 7 3 8H2c0-1 3-1 3-8m4 11h6"/>'),home:svg('<path d="m3 10 9-7 9 7M5 9v12h14V9"/>'),close:svg('<path d="m6 6 12 12M6 18 18 6"/>'),check:svg('<path d="m5 12 5 5L20 6"/>'),info:svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>'),download:svg('<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>'),keyboard:svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M7 16h10"/>'),cursor:svg('<path d="m5 2 14 12-7 1-3 7z"/>'),shuffle:svg('<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-2 4-4m4-4c1-2 2-4 4-4h3m-4-4 4 4-4 4"/>'),back:svg('<path d="m15 4-8 8 8 8"/>'),folder:svg('<path d="M3 6h7l2 3h9v12H3z"/>'),play:svg('<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>')};
  icons.gameplay=svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/>');
  icons.skin=svg('<path d="M14.5 3.5 20.5 9.5 11 19H5v-6zM12.5 5.5l6 6M5 19l-2 2"/>');
  icons.audio=svg('<path d="M3 9h4l5-5v16l-5-5H3zM16 8q5 4 0 8M19 5q8 7 0 14"/>');
  window.osuIcons=icons;
  const makeButton=(id,label,icon)=>`<button id="${id}" type="button" class="toolbarButton" aria-label="${label}">${icons[icon]}</button>`;
  let toolbar=document.getElementById('topBar');
  if(!toolbar){
    toolbar=document.createElement('header');toolbar.id='resultToolbar';toolbar.className='shellToolbar';
    toolbar.innerHTML=`<div class="left">${makeButton('toolbarSettings','Settings','settings')}${makeButton('resultHome','Return to song selection','home')}</div><div class="right"><span class="resultPlayer">${window.osuProfile?.name||'osuPlayer1'}</span><img src="assets/pfp.png" alt=""/>${makeButton('notificationToggle','Notifications','bell')}</div>`;
    document.body.append(toolbar);
    document.getElementById('resultHome').onclick=()=>{if(window.playback)window.playback.quit();else document.getElementById('results-overlay')?.dispatchEvent(new Event('osu:dispose'));};
  }else{
    toolbar.querySelector('.left').insertAdjacentHTML('afterbegin',makeButton('toolbarSettings','Settings','settings').replace('class="toolbarButton"','class="toolbarButton wide"'));
    toolbar.querySelector('.right').insertAdjacentHTML('beforeend',makeButton('notificationToggle','Notifications','bell'));
  }
  const menuSettings=document.getElementById('menuSettings');
  if(menuSettings)menuSettings.setAttribute('aria-label','Settings');
  if(menuSettings)menuSettings.innerHTML=`<span class="menuSettingsContent">${icons.settings}<span>settings</span></span>`;
  const shell=document.createElement('div');shell.id='shellOverlays';
  const audioControls=[
    ['musicVolume','Music','Menu music, song previews and beatmap music. Linked to the main-menu volume dial.'],
    ['hitSoundVolume','Hit sounds','Circle hits, slider ticks and spinner hits.'],
    ['effectVolume','Other effects','Menu sounds, combo breaks, failure sounds and tutorial audio.']
  ];
  const audioSection=`<section id="audioSettings" class="settingsSection"><h2>Audio</h2><h3>Volume</h3>${audioControls.map(([key,label,hint])=>`<div class="rangeSetting" data-search="audio volume ${label.toLowerCase()} ${hint.toLowerCase()}"><label for="${key}">${label}<output id="${key}Value" for="${key}"></output></label><input id="${key}" type="range" min="0" max="100" step="1"/><p>${hint}</p></div>`).join('')}</section>`;
  const skinSection=`<section id="skinSettings" class="settingsSection"><h2>Skin</h2><div class="skinPreview" id="skinPreview" aria-hidden="true"></div><div class="settingRow" data-search="skin current select"><label for="skinSelect">Current skin</label><select id="skinSelect" class="settingsDropdown"></select></div><div class="settingsButtons" data-search="skin browse import delete osk download"><button id="skinBrowse" type="button" class="settingsButton primary">Browse skins</button><button id="skinImport" type="button" class="settingsButton">Import .osk</button><button id="skinDelete" type="button" class="settingsButton danger">Delete skin</button><input id="skinFile" type="file" accept=".osk,.zip" hidden/></div><div class="settingRow" data-search="skin slider ball tint colour"><label for="sliderBallTint">Tint slider ball<small>Follow the skin, or force it on or off.</small></label><select id="sliderBallTint" class="settingsDropdown"><option value="skin">Skin default</option><option value="on">Always</option><option value="off">Never</option></select></div></section>`;
  shell.innerHTML=`<div id="shellScrim" hidden></div>
    <section id="settingsPanel" class="sidePanel settingsPanel" role="dialog" aria-modal="true" aria-labelledby="settingsTitle" hidden>
      <nav class="settingsNav" aria-label="Settings categories">${[["inputSettings","keyboard","Input"],["cursorSettings","cursor","Cursor"],["gameplaySettings","gameplay","Gameplay"],["skinSettings","skin","Skin"],["audioSettings","audio","Audio"]].map(([id,icon,label],index)=>`<button type="button" data-section="${id}"${index?"":" class=\"active\""}><i class="navIndicator"></i>${icons[icon]}<span>${label}</span></button>`).join("")}</nav>
      <div class="settingsBody"><div class="settingsScroll"><header class="settingsHeader"><h1 id="settingsTitle">settings</h1><p>change the way lazer! behaves</p></header><div class="settingsSearch"><input id="settingsSearch" type="search" placeholder="type to search" aria-label="Search settings" autocomplete="off"/></div>
      <section id="inputSettings" class="settingsSection"><h2>Input</h2><h3>Keyboard</h3><div class="settingRow" data-search="keyboard key binding input"><span>Primary hit key</span><button class="keyBinding" id="bindKey1" type="button" data-binding="1"></button></div><div class="settingRow" data-search="keyboard key binding input"><span>Secondary hit key</span><button class="keyBinding" id="bindKey2" type="button" data-binding="2"></button></div><p id="bindingHint" role="status">Select a key to change its binding.</p><h3>Mouse</h3><label class="settingRow" data-search="disable mouse buttons clicks input"><span>Disable mouse buttons in gameplay</span><input id="disableMouseButtons" type="checkbox" class="toggleSwitch"/></label></section>
      <section id="cursorSettings" class="settingsSection"><h2>Cursor</h2><div class="rangeSetting" data-search="cursor size"><label for="cursorSize">Cursor size <output id="cursorSizeValue"></output></label><input id="cursorSize" type="range" min="0.5" max="2" step="0.05"/><div class="cursorPreview"><img src="assets/cursor.png" alt="Cursor size preview"/></div></div><div class="rangeSetting" data-search="cursor sensitivity mouse"><label for="cursorSensitivity">Cursor sensitivity <output id="cursorSensitivityValue"></output></label><input id="cursorSensitivity" type="range" min="0.4" max="3" step="0.05"/><p>Custom sensitivity captures the mouse during play. Press Esc to pause.</p></div><label class="settingRow" data-search="cursor hardware latency input lag responsive"><span>Hardware cursor<small>Your system draws the cursor, so it follows the mouse with no delay. Very large cursors, rotating cursors and custom sensitivity use the in-game cursor.</small></span><input id="hardwareCursor" type="checkbox" class="toggleSwitch"/></label></section><section id="gameplaySettings" class="settingsSection"><h2>Gameplay</h2><h3>Background</h3><div class="rangeSetting" data-search="gameplay background dim darken"><label for="backgroundDim">Background dim<output id="backgroundDimValue" for="backgroundDim"></output></label><input id="backgroundDim" type="range" min="0" max="100" step="1"/><p>Darkens the beatmap background and video behind the playfield.</p></div><label class="settingRow" data-search="gameplay storyboard background beatmap"><span>Storyboard<small>The tutorial always shows its storyboard.</small></span><input id="storyboardEnabled" type="checkbox" class="toggleSwitch"/></label><label class="settingRow" data-search="gameplay video background beatmap"><span>Background video<small>Videos depend on the archive and browser codec support.</small></span><input id="videoEnabled" type="checkbox" class="toggleSwitch"/></label><h3>HUD</h3><label class="settingRow" data-search="gameplay hud key overlay keys counter input"><span>Show key overlay<small>The skin's key counter on the right during gameplay.</small></span><input id="keyOverlay" type="checkbox" class="toggleSwitch"/></label><h3>Hit objects</h3><label class="settingRow" data-search="gameplay snaking sliders slider animation"><span>Snaking sliders</span><input id="snakingSliders" type="checkbox" class="toggleSwitch"/></label><label class="settingRow" data-search="gameplay beatmap colours colors combo"><span>Beatmap colours<small>Use the combo colours chosen by the mapper.</small></span><input id="beatmapColours" type="checkbox" class="toggleSwitch"/></label><div class="settingRow" data-search="gameplay cursor trail performance"><label for="cursorTrail">Cursor trail<small>Lower it on slower devices.</small></label><select id="cursorTrail" class="settingsDropdown"><option value="high">High</option><option value="low">Low</option><option value="off">Off</option></select></div></section>${skinSection}${audioSection}<div class="settingsFooter"><button id="resetInputSettings" type="button" class="settingsButton">Restore defaults</button></div></div></div>
    </section>
    <section id="notificationsPanel" class="sidePanel notificationsPanel" role="dialog" aria-modal="true" aria-label="Notifications" hidden><button class="panelClose" type="button" aria-label="Close notifications">${icons.close}</button><header class="notificationHeading"><h2>NOTIFICATIONS <span id="notificationCount">0</span></h2><button id="clearNotifications" type="button">CLEAR ALL</button></header><div id="notificationHistory"></div><header class="notificationHeading"><h2>RUNNING TASKS <span id="taskCount">0</span></h2><button id="cancelTasks" type="button">CANCEL ALL</button></header><div id="runningTasks"></div></section>
    <div id="notificationStack"><div id="notificationToasts" aria-live="polite" aria-relevant="additions"></div></div>`;
  document.body.append(shell);
  // The persistent download box shares the toast stack, outside both side panels.
  // Other messages flow below it instead of covering its live counter.
  document.getElementById('notificationStack').prepend(document.getElementById('starterStatus'));
  const settings=document.getElementById('settingsPanel'),notifications=document.getElementById('notificationsPanel'),scrim=document.getElementById('shellScrim');
  const toggles={settings:document.getElementById('toolbarSettings'),notifications:document.getElementById('notificationToggle')};
  for(const [name,button] of Object.entries(toggles)){button.setAttribute('aria-controls',name+'Panel');button.setAttribute('aria-expanded','false');}
  let active=null,origin=null,binding=null,closeToken=0;
  function close(){
    if(!active)return;
    const panel=active==='settings'?settings:notifications;active=null;binding=null;++closeToken;
    panel.classList.remove('open');panel.inert=true;scrim.classList.remove('open');document.body.classList.remove('shell-open');
    for(const button of Object.values(toggles))button.setAttribute('aria-expanded','false');
    const token=closeToken;setTimeout(()=>{if(token===closeToken){panel.hidden=true;scrim.hidden=true;}},350);
    origin?.focus({preventScroll:true});renderSettings();
  }
  function open(name,source){
    if(active===name)return close();
    ++closeToken;
    settings.hidden=true;notifications.hidden=true;settings.classList.remove('open');notifications.classList.remove('open');
    window.osuMusicPlayer?.close();window.osuBrowse?.close();
    origin=source||document.activeElement;active=name;
    const panel=name==='settings'?settings:notifications;panel.hidden=false;panel.inert=false;scrim.hidden=false;
    document.body.classList.add('shell-open');
    for(const [key,button] of Object.entries(toggles))button.setAttribute('aria-expanded',String(key===name));
    if(name==='notifications'){history.forEach(note=>note.read=true);saveHistory();renderNotifications();document.getElementById('notificationToasts').replaceChildren();}
    requestAnimationFrame(()=>{panel.classList.add('open');scrim.classList.add('open');window.osuFocus(name==='settings'?document.getElementById('settingsSearch'):panel.querySelector('.panelClose'));if(name==='settings')trackSection();});
  }
  window.osuShell={openSettings:source=>open('settings',source),openNotifications:source=>open('notifications',source),close,get active(){return active;}};
  toggles.settings.onclick=()=>open('settings',toggles.settings);toggles.notifications.onclick=()=>open('notifications',toggles.notifications);
  if(menuSettings)menuSettings.onclick=()=>open('settings',menuSettings);
  scrim.onclick=close;shell.querySelectorAll('.panelClose').forEach(button=>button.onclick=close);
  const formatKey=code=>code.replace(/^Key/,'').replace(/^Digit/,'').replace(/^Numpad/,'Num ').replace('Space','Space');
  function renderAudio(){
    const state=window.osuSettings.value;
    for(const[key]of audioControls){
      const percent=Math.round((key==='musicVolume'?window.osuVolume.value:state[key])*100),input=document.getElementById(key);
      input.value=percent;input.setAttribute('aria-valuetext',percent+'%');document.getElementById(key+'Value').value=percent+'%';
    }
  }
  function renderSettings(){
    const state=window.osuSettings.value;
    for(const n of [1,2]){const button=document.getElementById('bindKey'+n);button.textContent=binding===n?'Press a key…':formatKey(state['key'+n]);button.classList.toggle('listening',binding===n);}
    document.getElementById('disableMouseButtons').checked=state.disableMouseButtons;
    for(const key of ['cursorSize','cursorSensitivity']){document.getElementById(key).value=state[key];document.getElementById(key+'Value').value=Number(state[key]).toFixed(2)+'x';}
    settings.querySelector('.cursorPreview img').style.width=48*state.cursorSize+'px';
    for(const key of ['storyboard','video'])document.getElementById(key+'Enabled').checked=state[key];
    for(const key of ['snakingSliders','beatmapColours','keyOverlay','hardwareCursor'])document.getElementById(key).checked=state[key];
    for(const key of ['cursorTrail','sliderBallTint'])document.getElementById(key).value=state[key];
    const dim=Math.round(state.backgroundDim*100);document.getElementById('backgroundDim').value=dim;document.getElementById('backgroundDimValue').value=dim+'%';
    window.osuSkinSettings?.render(state);
    renderAudio();
    settings.querySelectorAll('input[type=range]').forEach(fillRange);
  }
  function fillRange(input){input.style.setProperty('--fill',(input.value-input.min)/(input.max-input.min)*100+'%');}
  for(const n of [1,2])document.getElementById('bindKey'+n).onclick=()=>{binding=n;document.getElementById('bindingHint').textContent='Press a key. Esc cancels.';renderSettings();};
  document.getElementById('disableMouseButtons').onchange=event=>window.osuSettings.update({disableMouseButtons:event.target.checked});
  for(const key of ['storyboard','video'])document.getElementById(key+'Enabled').onchange=event=>window.osuSettings.update({[key]:event.target.checked});
  for(const key of ['snakingSliders','beatmapColours','keyOverlay','hardwareCursor'])document.getElementById(key).onchange=event=>window.osuSettings.update({[key]:event.target.checked});
  document.getElementById('backgroundDim').oninput=event=>window.osuSettings.update({backgroundDim:Number(event.target.value)/100});
  for(const key of ['cursorTrail','sliderBallTint'])document.getElementById(key).onchange=event=>window.osuSettings.update({[key]:event.target.value});
  for(const key of ['cursorSize','cursorSensitivity'])document.getElementById(key).oninput=event=>window.osuSettings.update({[key]:Number(event.target.value)});
  for(const[key]of audioControls)document.getElementById(key).oninput=event=>{
    const value=Number(event.target.value)/100;
    if(key==='musicVolume')window.osuVolume.set(value);else window.osuSettings.update({[key]:value});
  };
  window.addEventListener('osu:settings-changed',renderSettings);
  window.addEventListener('osu:volume-changed',renderAudio);
  document.getElementById('resetInputSettings').onclick=()=>{binding=null;window.osuSettings.reset();window.osuVolume.reset();};
  settings.addEventListener('input',event=>{if(event.target.type==='range')fillRange(event.target);});
  document.getElementById('settingsSearch').oninput=event=>{
    const query=event.target.value.trim().toLowerCase();
    settings.querySelectorAll('[data-search]').forEach(row=>row.hidden=!row.dataset.search.includes(query));
    for(const section of settings.querySelectorAll('.settingsSection')){
      let heading=null,headingHasRows=false,sectionHasRows=false;
      const close=()=>{if(heading)heading.hidden=Boolean(query)&&!headingHasRows;};
      for(const child of section.children){
        if(child.tagName==='H3'){close();heading=child;headingHasRows=false;continue;}
        if(child.matches('[data-search]')&&!child.hidden){headingHasRows=true;sectionHasRows=true;}
      }
      close();
      for(const extra of section.querySelectorAll('.skinPreview,#bindingHint'))extra.hidden=Boolean(query);
      section.hidden=Boolean(query)&&!sectionHasRows;
    }
    settingsScroll.scrollTop=0;trackSection();
  };
  const settingsScroll=settings.querySelector('.settingsScroll'),navButtons=[...settings.querySelectorAll('[data-section]')],sections=navButtons.map(button=>document.getElementById(button.dataset.section));
  let currentSection=null,sectionFrame=0,sectionLock=0;
  function selectSection(section){
    if(section===currentSection)return;currentSection=section;
    navButtons.forEach(button=>button.classList.toggle('active',button.dataset.section===section.id));
    sections.forEach(item=>item.classList.toggle('current',item===section));
  }
  function trackSection(){
    sectionFrame=0;
    const view=settingsScroll.getBoundingClientRect(),line=view.top+settings.querySelector('.settingsSearch').offsetHeight+view.height*.1;
    const visible=sections.filter(section=>!section.hidden&&section.getClientRects().length);
    const atEnd=settingsScroll.scrollTop+settingsScroll.clientHeight>=settingsScroll.scrollHeight-2;
    const pick=atEnd?visible.at(-1):visible.filter(section=>section.getBoundingClientRect().top<=line).at(-1)||visible[0];
    if(pick&&performance.now()>sectionLock)selectSection(pick);
    settings.style.setProperty('--header-alpha',Math.min(1,settingsScroll.scrollTop/settings.querySelector('.settingsHeader').offsetHeight).toFixed(3));
  }
  settingsScroll.addEventListener('scroll',()=>{if(!sectionFrame)sectionFrame=requestAnimationFrame(trackSection);},{passive:true});
  function scrollToSection(section){selectSection(section);sectionLock=performance.now()+800;window.osuSmoothScroll?.to(settingsScroll,section.offsetTop-settings.querySelector('.settingsSearch').offsetHeight);}
  navButtons.forEach((button,index)=>button.onclick=()=>scrollToSection(sections[index]));
  sections.forEach(section=>section.addEventListener('click',event=>{if(section!==currentSection){event.preventDefault();event.stopPropagation();scrollToSection(section);}},true));
  selectSection(sections[0]);
  document.addEventListener('keydown',event=>{
    if(!active)return;
    if(binding){
      event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
      if(event.key==='Escape'){binding=null;renderSettings();document.getElementById('bindingHint').textContent='Binding unchanged.';return;}
      const other=window.osuSettings.value['key'+(binding===1?2:1)];
      if(event.ctrlKey||event.metaKey||event.altKey||['Tab','Control','Alt','Meta','Unidentified'].includes(event.key)||!event.code||!event.keyCode||event.code===other){document.getElementById('bindingHint').textContent='Choose an unused key without Ctrl, Alt or Meta.';return;}
      const n=binding;binding=null;window.osuSettings.update({['key'+n]:event.code,['key'+n+'KeyCode']:event.keyCode});document.getElementById('bindingHint').textContent='Key binding saved.';return;
    }
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();return;}
    if(event.key==='Tab'){
      const panel=active==='settings'?settings:notifications;const items=[...panel.querySelectorAll('button,input,[tabindex="0"]')].filter(node=>!node.disabled&&node.getClientRects().length);
      if(items.length && (event.shiftKey?document.activeElement===items[0]:document.activeElement===items.at(-1))){event.preventDefault();(event.shiftKey?items.at(-1):items[0]).focus();}
    }
  },true);
  let history=[];
  try{history=JSON.parse(sessionStorage.getItem('osu:notifications')||'[]');if(!Array.isArray(history))history=[];history=history.filter(note=>typeof note.message==='string').slice(-60);}catch{}
  const tasks=new Map();
  let taskFrame=0;
  function saveHistory(){try{sessionStorage.setItem('osu:notifications',JSON.stringify(history));}catch{}}
  function dismiss(id){history=history.filter(note=>note.id!==id);saveHistory();renderNotifications();}
  function card(note,{task=false}={}){
    const node=document.createElement('article');node.className='notificationCard'+(note.error?' error':'')+(!note.read?' unread':'');
    node.innerHTML=`<span class="notificationIcon">${icons[task?'download':note.error?'info':'check']}</span><div class="notificationContent"><p></p></div><button type="button" class="notificationDismiss" aria-label="${task?'Cancel download':'Dismiss notification'}">${task?icons.close:icons.check}</button>`;
    node.querySelector('p').textContent=note.message;
    node.querySelector('button').onclick=event=>{event.stopPropagation();task?window.osuDownloads?.cancel(note.id):dismiss(note.id);};
    // Clicking a "ready to play" notification opens that beatmap in song select.
    if(note.mapId&&!task){node.classList.add('clickable');node.tabIndex=0;node.onclick=()=>{note.read=true;saveHistory();node.remove();window.osuGoToBeatmap?.(note.mapId);};}
    if(note.skinId&&!task){node.classList.add('clickable');node.tabIndex=0;node.onclick=()=>{note.read=true;saveHistory();node.remove();window.osuSkins?.use(note.skinId).then(()=>post('Skin changed.'));};}
    if(task){const progress=document.createElement('progress');progress.max=1;if(note.fraction!=null)progress.value=note.fraction;node.querySelector('.notificationContent').append(progress);}
    return node;
  }
  function renderNotifications(){
    document.getElementById('notificationCount').textContent=history.length;
    document.getElementById('notificationHistory').replaceChildren(...[...history].reverse().map(note=>card(note)));
    const unread=history.filter(note=>!note.read).length;
    toggles.notifications.dataset.count=unread?String(unread):'';
    toggles.notifications.setAttribute('aria-label',`Notifications${unread?', '+unread+' unread':''}`);
    document.getElementById('clearNotifications').disabled=!history.length;renderTasks();
  }
  function renderTasks(){
    document.getElementById('taskCount').textContent=tasks.size;
    document.getElementById('runningTasks').replaceChildren(...[...tasks.values()].map(note=>card(note,{task:true})));
    document.getElementById('cancelTasks').disabled=!tasks.size;
  }
  function post(message,error=false,{quiet=false,mapId=null,skinId=null}={}){
    const note={id:crypto.randomUUID(),message:String(message),error:Boolean(error),read:active==='notifications',time:Date.now(),mapId,skinId};
    history.push(note);history=history.slice(-60);saveHistory();renderNotifications();
    if(quiet||active==='notifications')return;
    const tray=document.getElementById('notificationToasts'),node=card(note);node.querySelector('button').onclick=event=>{event.stopPropagation();note.read=true;saveHistory();renderNotifications();node.remove();};
    tray.prepend(node);while(tray.children.length>3)tray.lastElementChild.remove();
    const hide=()=>{if((node.matches(':hover')&&!window.osuTouch())||node.contains(document.activeElement)){setTimeout(hide,2000);return;}node.classList.add('leaving');setTimeout(()=>node.remove(),400);};
    setTimeout(hide,error?12000:5000);
  }
  window.osuToast=post;
  document.getElementById('clearNotifications').onclick=()=>{history=[];saveHistory();renderNotifications();};
  document.getElementById('cancelTasks').onclick=()=>{for(const [id,task] of tasks)(task.kind==='skin'?window.osuSkins:window.osuDownloads)?.cancel(id);};
  document.addEventListener('osu:download-progress',event=>{
    const {id,state,fraction,message,background,kind,name}=event.detail;
    if(kind==='skin'){
      if(['installed','error','cancelled'].includes(state)){
        tasks.delete(id);
        const text=state==='installed'?`${name} is ready. Click to use it.`:state==='error'?`Could not download the skin ${name}. ${message||''}`:`${name} download cancelled.`;
        post(text,state==='error',{quiet:background||state==='cancelled',skinId:state==='installed'?id:null});
      }else{
        tasks.set(id,{id,kind,message:`${state==='queued'?'Queued':state==='importing'?'Saving':'Downloading'} skin ${name}`,fraction,read:true});
        if(!taskFrame)taskFrame=requestAnimationFrame(()=>{taskFrame=0;renderTasks();});
      }
      return;
    }
    if(['installed','error','cancelled'].includes(state)){
      tasks.delete(id);
      const title=window.osuLibrary?.maps?.get?.(String(id))?.title;
      const text=state==='installed'?`${title||'Beatmap '+id} is ready to play. Click to open it.`:state==='error'?`Could not download beatmap ${id}. ${message||''}`:`Beatmap ${id} download cancelled.`;
      post(text,state==='error',{quiet:background||state==='cancelled',mapId:state==='installed'?String(id):null});
    }else{
      tasks.set(id,{id,message:`${state==='queued'?'Queued':state==='importing'?'Importing':'Downloading'} beatmap ${id}`,fraction,read:true});
      if(!taskFrame)taskFrame=requestAnimationFrame(()=>{taskFrame=0;renderTasks();});
    }
  });
  document.getElementById('toast')?.remove();renderSettings();renderNotifications();
})();
