const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');const root=path.join(__dirname,'../app/src/main/assets');
const tick=()=>new Promise(r=>setTimeout(r,30));
test('failed voice chat cannot replace a newly typed draft',async()=>{
 let rejectChat;const f=await fixture({'speech-listen':async()=>'Old spoken request',chat:()=>new Promise((resolve,reject)=>rejectChat=reject)});
 try{
  f.$('voice-conversation').click();await tick();assert.ok(rejectChat);
  f.$('prompt').value='New draft while waiting';f.$('prompt').dispatchEvent(new f.w.Event('input'));
  rejectChat(Error('Request failed'));await tick();await tick();
  assert.equal(f.$('prompt').value,'New draft while waiting');assert.equal(f.data.studio.chat.messages.length,0);assert.equal(f.$('voice-conversation').getAttribute('aria-pressed'),'false');
 }finally{f.dom.window.close();}
});
for(const phase of ['profiles','context'])test('typing during delayed '+phase+' preparation keeps the newer draft',async()=>{
 let release,calls=0;const pending=new Promise(r=>release=r);
 const profiles=[{id:'venice',name:'Venice AI',kind:'openai',base:'https://api.venice.ai/api/v1',model:'fixture-code-model',hasKey:true}];
 const f=await fixture({[phase]:async()=>{if(++calls>1)await pending;return phase==='profiles'?profiles:{url:'https://example.com',title:'Fixture'};}});
 try{
  f.$('send-context').checked=true;f.$('prompt').value='Original request';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();assert.equal(calls,2);
  f.$('prompt').value='New unsent draft';f.$('prompt').dispatchEvent(new f.w.Event('input'));release();await tick();await tick();
  assert.equal(f.$('prompt').value,'New unsent draft');assert.equal(f.calls.find(c=>c.op==='chat').args.messages[0].content,'Original request');
 }finally{f.dom.window.close();}
});
test('Mic appends to the current unsent draft and never submits it',async()=>{
 let recognize;const f=await fixture({'speech-listen':()=>new Promise(r=>recognize=r)});
 try{
  f.$('prompt').value='Typed draft';f.$('mic').click();await tick();
  f.$('prompt').value+=' and later edit';f.$('prompt').dispatchEvent(new f.w.Event('input'));
  recognize('Dictated addition');await tick();
  assert.equal(f.$('prompt').value,'Typed draft and later edit\nDictated addition');
  assert.equal(f.calls.some(c=>c.op==='chat'),false);assert.match(f.$('voice-status').textContent,/Review and send/);
 }finally{f.dom.window.close();}
});
test('Voice conversation refuses to start with an unsent draft',async()=>{
 const f=await fixture();try{
  f.$('prompt').value='Keep this unsent draft';f.$('voice-conversation').click();await tick();
  assert.equal(f.$('prompt').value,'Keep this unsent draft');assert.equal(f.calls.some(c=>c.op==='speech-listen'||c.op==='chat'),false);
  assert.match(f.$('voice-status').textContent,/Send or clear your draft/);assert.equal(f.$('voice-conversation').getAttribute('aria-pressed'),'false');
 }finally{f.dom.window.close();}
});
test('typing during conversation stops recognition and ignores its stale result',async()=>{
 let recognize;const f=await fixture({'speech-listen':()=>new Promise(r=>recognize=r)});
 try{
  f.$('voice-conversation').click();await tick();f.$('prompt').value='New typed draft';f.$('prompt').dispatchEvent(new f.w.Event('input'));
  recognize('Stale spoken text');await tick();assert.equal(f.$('prompt').value,'New typed draft');assert.equal(f.calls.some(c=>c.op==='chat'),false);
  assert.equal(f.$('voice-conversation').getAttribute('aria-pressed'),'false');assert.match(f.$('voice-status').textContent,/Send or clear your draft/);
 }finally{f.dom.window.close();}
});
test('failed skill save cannot erase a queued save or newer draft edits',async()=>{
 let rejectFirst,attempts=0;const firstWrite=new Promise((resolve,reject)=>{rejectFirst=reject;});
 const f=await fixture({'put-store':async(args,data)=>{
  if(args.key==='studio'&&++attempts===1)await firstWrite;
  if(args.expectedRevision!==undefined)assert.equal(args.expectedRevision,data[args.key]?._revision||0);
  data[args.key]=JSON.parse(JSON.stringify(args.value));return true;
 }},'#workbench');
 try{
  f.$('skill-mode').click();f.$('skill-name').value='First';f.$('skill-instructions').value='First instructions';
  f.$('skill-instructions').dispatchEvent(new f.w.Event('input'));f.$('save-skill').click();await tick();assert.equal(attempts,1);
  f.$('new-skill').click();f.$('skill-name').value='Second';f.$('skill-instructions').value='Second submitted instructions';
  f.$('skill-instructions').dispatchEvent(new f.w.Event('input'));f.$('save-skill').click();
  f.$('skill-name').value='Second, newer draft';f.$('skill-instructions').value='Keep newer unsaved edit';f.$('skill-instructions').dispatchEvent(new f.w.Event('input'));
  rejectFirst(Error('Temporary save failure'));await tick();await tick();
  assert.equal(f.data.studio.skills.length,1);assert.equal(f.data.studio.skills[0].name,'Second');assert.equal(f.data.studio.skills[0].instructions,'Second submitted instructions');
  assert.equal(f.data.studio.skillDraft.name,'Second, newer draft');assert.equal(f.$('skill-instructions').value,'Keep newer unsaved edit');assert.equal(f.$('saved-skills').textContent,'Second');
 }finally{f.dom.window.close();}
});
test('blank skill export shows validation feedback without exporting',async()=>{
 const f=await fixture({},'#workbench');try{f.$('skill-mode').click();f.$('export-skill').click();assert.match(f.$('skill-status').textContent,/Invalid skill/);assert.equal(f.calls.some(c=>c.op==='export-file'),false);}finally{f.dom.window.close();}
});
test('voice restart controls are disabled while a cloud request is pending and Stop remains available',async()=>{
 let finish;const f=await fixture({chat:()=>new Promise(r=>finish=r)});
 try{f.$('prompt').value='Hello';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();assert.equal(f.$('mic').disabled,true);assert.equal(f.$('voice-conversation').disabled,true);assert.equal(f.$('voice-stop').disabled,false);finish({text:'Done'});await tick();await tick();assert.equal(f.$('mic').disabled,false);assert.equal(f.$('voice-conversation').disabled,false);}finally{f.dom.window.close();}
});
async function fixture(overrides={},hash=''){
 const data={},calls=[],dom=new JSDOM(fs.readFileSync(path.join(root,'studio/index.html'),'utf8'),{url:'https://appassets.androidplatform.net/assets/studio/index.html'+hash,runScripts:'outside-only'});const w=dom.window;
 w.confirm=()=>true;w.Host={call:async(op,args={})=>{calls.push({op,args});if(overrides[op])return overrides[op](args,data);if(op==='get-store')return data[args.key]||null;if(op==='put-store'){if(args.expectedRevision!==undefined)assert.equal(args.expectedRevision,data[args.key]?._revision||0);data[args.key]=JSON.parse(JSON.stringify(args.value));return true;}if(op==='profiles')return [{id:'venice',name:'Venice AI',kind:'openai',base:'https://api.venice.ai/api/v1',model:'fixture-code-model',hasKey:true}];if(op==='context')return {url:'https://example.com/Create',title:'Fixture',...(args.includePage?{page:{text:'Explicitly shared'}}:{})};if(op==='chat')return {text:'Done.\n```javascript\n// ==UserScript==\n// @name AI draft\n// @match https://example.com/*\n// @grant none\n// ==/UserScript==\nwindow.fromAI=true;\n```',truncated:false};if(op==='run-script')return 'Ran test';return true;}};
 w.eval(fs.readFileSync(path.join(root,'pins.js'),'utf8'));w.eval(fs.readFileSync(path.join(root,'studio/engine.js'),'utf8'));w.eval(fs.readFileSync(path.join(root,'studio/workspace.js'),'utf8'));w.eval(fs.readFileSync(path.join(root,'studio/studio.js'),'utf8'));await tick();return {dom,w,data,calls,$:id=>w.document.getElementById(id)};
}
test('manual activation saves disabled and runs only after Activate is pressed',async()=>{
 const f=await fixture({},'#workbench');try{
  f.$('script-manual').click();assert.equal(f.$('script-enabled').checked,false);assert.equal(f.$('script-saved-only').checked,false);
  f.$('save-script').click();await tick();await tick();
  assert.equal(f.data.studio.scripts[0].enabled,false);assert.equal(f.data.studio.scripts[0].activation,'manual');
  assert.equal(f.calls.filter(c=>c.op==='run-script').length,0);assert.equal(f.$('run-script').disabled,false);
  f.$('run-script').click();await tick();await tick();
  assert.equal(f.calls.filter(c=>c.op==='run-script').length,1);assert.equal(f.data.studio.scripts[0].enabled,false);
 }finally{f.dom.window.close();}
});
test('activation choices stay exclusive and saving automatic never runs the current page',async()=>{
 const f=await fixture({},'#workbench');try{
  f.$('script-manual').click();f.$('script-enabled').click();assert.equal(f.$('script-manual').checked,false);assert.equal(f.$('run-script').disabled,true);
  f.$('save-script').click();await tick();await tick();assert.equal(f.data.studio.scripts[0].enabled,true);assert.equal(f.calls.some(c=>c.op==='run-script'),false);
  f.$('script-saved-only').click();f.$('save-script').click();await tick();await tick();
  assert.equal(f.data.studio.scripts[0].enabled,false);assert.equal(f.data.studio.scripts[0].activation,'saved');assert.equal(f.$('run-script').disabled,true);
 }finally{f.dom.window.close();}
});
test('failed script save preserves the draft and does not leave a phantom installed script',async()=>{
 const f=await fixture({'put-store':async()=>{throw Error('Save declined');}},'#workbench');try{
  f.$('script-name').value='Keep this draft';f.$('save-script').click();await tick();await tick();
  assert.equal(f.$('script-name').value,'Keep this draft');assert.equal(f.$('script-list').querySelectorAll('button').length,0);assert.match(f.$('status').textContent,/Save declined/);
 }finally{f.dom.window.close();}
});
test('website and Magic shortcuts keep the current draft before leaving the editor',async()=>{
 const f=await fixture({},'#workbench');try{
  f.$('script-name').value='Unsent draft';f.$('script-name').dispatchEvent(new f.w.Event('input'));
  f.$('back-to-site').click();await tick();await tick();assert.equal(f.data.studio.draft.name,'Unsent draft');assert.equal(f.calls.filter(c=>c.op==='return-to-site').length,1);
  f.$('magic-scripts').click();await tick();await tick();assert.equal(f.calls.filter(c=>c.op==='script-discovery').length,1);
 }finally{f.dom.window.close();}
});
test('native Magic saves merge back into the editor without dropping scripts or drafts',async()=>{
 const f=await fixture({'put-store':async(args,data)=>{if(args.expectedRevision!==(data[args.key]?._revision||0))throw Error('Workspace changed in another tab.');data[args.key]=JSON.parse(JSON.stringify(args.value));return true;}},'#workbench');try{
  f.$('save-script').click();await tick();await tick();
  f.data.studio.scripts.push({id:'native-script',name:'Native addition',code:f.$('code').value,enabled:false,activation:'manual'});f.data.studio._revision++;
  f.$('script-name').value='Keep open draft';f.$('script-name').dispatchEvent(new f.w.Event('input'));f.$('back-to-site').click();await tick();await tick();
  assert.equal(f.data.studio.scripts.length,2);assert.equal(f.data.studio.scripts.find(s=>s.id==='native-script').activation,'manual');assert.equal(f.data.studio.draft.name,'Keep open draft');assert.equal(f.calls.filter(c=>c.op==='return-to-site').length,1);
 }finally{f.dom.window.close();}
});
test('concurrent edits to the same saved source keep the draft and refuse to overwrite',async()=>{
 const f=await fixture({'put-store':async(args,data)=>{if(args.expectedRevision!==(data[args.key]?._revision||0))throw Error('Workspace changed in another tab.');data[args.key]=JSON.parse(JSON.stringify(args.value));return true;}},'#workbench');try{
  f.$('save-script').click();await tick();await tick();f.data.studio.scripts[0].code+='\n// Remote change';f.data.studio._revision++;
  f.$('code').value+='\n// Local change';f.$('code').dispatchEvent(new f.w.Event('input'));f.$('save-script').click();await tick();await tick();
  assert.match(f.data.studio.scripts[0].code,/Remote change/);assert.doesNotMatch(f.data.studio.scripts[0].code,/Local change/);assert.match(f.$('code').value,/Local change/);assert.match(f.$('status').textContent,/changed in another screen/);
 }finally{f.dom.window.close();}
});
test('AI output becomes a disabled draft without a live execution request',async()=>{
 const f=await fixture();f.$('prompt').value='Make a script';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();await tick();assert.match(f.$('code').value,/window.fromAI/);assert.equal(f.$('script-enabled').checked,false);assert.equal(f.calls.some(c=>c.op==='run-script'),false);assert.equal(f.data.studio.scripts.length,0);assert.equal(f.data.studio.chat.messages.length,2);assert.equal(f.calls.find(c=>c.op==='chat').args.system.includes('Explicitly shared'),false);f.dom.window.close();
});
test('saving enables only the matching script and preserves its ID across edits',async()=>{
 const f=await fixture();f.$('code').value='// ==UserScript==\n// @name Test\n// @match https://example.com/*\n// @grant none\n// ==/UserScript==\nwindow.x=1;';f.$('script-name').value='Test';f.$('script-enabled').checked=true;f.$('code').dispatchEvent(new f.w.Event('input'));f.$('save-script').click();await tick();const id=f.data.studio.scripts[0].id;assert.equal(f.data.studio.scripts[0].enabled,true);f.$('code').value+='\nwindow.y=2;';f.$('code').dispatchEvent(new f.w.Event('input'));f.$('save-script').click();await tick();assert.equal(f.data.studio.scripts.length,1);assert.equal(f.data.studio.scripts[0].id,id);assert.match(f.data.studio.scripts[0].code,/window.y/);f.dom.window.close();
});
test('page context is opt-in and failed chat can be retried without duplicated history',async()=>{
 let first=true;const f=await fixture({chat:async()=>{if(first){first=false;throw Error('API 429');}return {text:'Success'};}});f.$('send-context').checked=true;f.$('prompt').value='Inspect page';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();await tick();assert.equal(f.data.studio.chat.messages.length,0);assert.equal(f.$('prompt').value,'Inspect page');assert.equal(f.$('send-context').checked,false);assert.match(f.calls.find(c=>c.op==='chat').args.system,/Explicitly shared/);f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();await tick();assert.equal(f.data.studio.chat.messages.length,2);f.dom.window.close();
});
test('editing while AI is pending does not overwrite the newer draft',async()=>{
 let finish;const response=new Promise(r=>finish=r);const f=await fixture({chat:()=>response});f.$('prompt').value='Generate';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();f.$('code').value+='\n// New human edit';f.$('code').dispatchEvent(new f.w.Event('input'));finish({text:'```javascript\n// ==UserScript==\n// @name Generated\n// @match https://example.com/*\n// ==/UserScript==\nwindow.a=1;\n```'});await tick();await tick();assert.match(f.$('code').value,/New human edit/);assert.doesNotMatch(f.$('code').value,/window.a=1/);f.dom.window.close();
});
test('tool backup includes current workspace pins and names without provider keys',async()=>{
 const f=await fixture();f.data.pins=[{id:'pin-1',title:'Music',url:'https://example.com',group:'pink',lat:10,lon:20}];f.data.options={workspaceNames:{pink:'Music'}};f.$('backup').click();await tick();await tick();const exported=f.calls.find(c=>c.op==='export-file');assert.ok(exported);const backup=JSON.parse(exported.args.text);assert.deepEqual(backup.pins,f.data.pins);assert.equal(backup.options.workspaceNames.pink,'Music');assert.equal(backup.profiles,undefined);assert.equal(backup.keys,undefined);f.dom.window.close();
});
test('Settings opens on first load and reused section routes preserve unsaved drafts',async()=>{
 const f=await fixture({},'#settings');
 try{
  assert.equal(f.$('settings').hidden,false);assert.equal(f.$('chat').hidden,true);
  assert.equal(f.w.document.querySelector('[data-section="settings"]').classList.contains('active'),true);
  f.w.document.querySelector('[data-section="scripts"]').click();assert.equal(f.w.location.hash,'#workbench');
  const draft=f.$('code').value+'\n// Keep this unsaved edit';f.$('code').value=draft;f.$('code').dispatchEvent(new f.w.Event('input'));f.$('prompt').value='Keep my unsent chat';
  f.w.location.hash='#settings';await tick();assert.equal(f.$('settings').hidden,false);
  f.w.location.hash='#providers';await tick();assert.equal(f.$('providers').hidden,false);
  f.w.location.hash='#unknown-section';await tick();assert.equal(f.$('chat').hidden,false);assert.equal(f.w.location.hash,'#chat');
  f.w.VoodooUI.show('scripts');assert.equal(f.$('scripts').hidden,false);assert.equal(f.w.location.hash,'#workbench');
  assert.equal(f.$('code').value,draft);assert.equal(f.$('prompt').value,'Keep my unsent chat');
  assert.equal(f.calls.filter(c=>c.op==='get-store'&&c.args.key==='studio').length,1);
 }finally{f.dom.window.close();}
});
test('chat still sends when unrelated Studio revision saving fails',async()=>{
 const f=await fixture({'put-store':async()=>{throw Error('Workspace changed in another tab');}});
 try{f.$('prompt').value='Hello';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();await tick();assert.ok(f.calls.some(c=>c.op==='chat'));assert.match(f.$('messages').textContent,/Done/);assert.match(f.$('status').textContent,/not saved/);}finally{f.dom.window.close();}
});
test('cloud script sharing is off by default and explicit per request',async()=>{
 const f=await fixture();
 try{f.$('prompt').value='Hi';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();await tick();const chat=f.calls.find(c=>c.op==='chat');assert.doesNotMatch(chat.args.system,/My Voodoo script|Current draft/);f.$('send-script').checked=true;f.$('prompt').value='Explain my script';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();await tick();assert.match(f.calls.filter(c=>c.op==='chat').at(-1).args.system,/Current draft/);assert.equal(f.$('send-script').checked,false);}finally{f.dom.window.close();}
});

test('Workbench skills persist, activate in prompts and retain editor changes across routes',async()=>{
 const f=await fixture({},'#workbench');
 try{
  assert.equal(f.$('scripts').hidden,false);assert.equal(f.$('skill-mode').textContent,'Skill editor');f.$('skill-mode').click();
  f.$('skill-name').value='Reviewer';f.$('skill-instructions').value='Keep protected lines unchanged.';f.$('skill-instructions').dispatchEvent(new f.w.Event('input'));
  f.$('use-skill').click();await tick();await tick();assert.equal(f.data.studio.skills.length,1);assert.equal(f.data.studio.activeSkillId,f.data.studio.skills[0].id);assert.equal(f.$('chat').hidden,false);
  f.$('prompt').value='Review';f.$('chat-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));await tick();await tick();assert.match(f.calls.find(c=>c.op==='chat').args.system,/Keep protected lines unchanged/);
  f.w.VoodooUI.show('workbench');assert.equal(f.$('skill-instructions').value,'Keep protected lines unchanged.');
  f.$('clear-skill').click();await tick();assert.equal(f.data.studio.activeSkillId,null);
 }finally{f.dom.window.close();}
});

test('Settings opens browsing history and saves the active-tab background preference',async()=>{
 const f=await fixture({},'#settings');
 try{
  assert.equal(f.$('settings').hidden,false);
  f.$('browsing-history').click();
  assert.ok(f.calls.some(c=>c.op==='show-browsing-history'));
  const keepRunning=f.$('opt-keepTabRunning');
  assert.equal(keepRunning.checked,false);
  keepRunning.click();
  await tick();
  assert.equal(f.data.options.keepTabRunning,true);
 }finally{f.dom.window.close();}
});

test('Customize saves colors and resets them without changing the homepage image',async()=>{
 const f=await fixture({},'#settings');
 try{
  f.data.options={homeImage:'data:image/png;base64,example'};
  f.$('addressAccent').value='#004488';
  f.$('interfaceAccent').value='#11aabb';
  f.$('scrollbarColor').value='#aa8833';
  f.$('appearance-form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));
  await tick();
  assert.equal(f.data.options.addressAccent,'#004488');
  assert.equal(f.w.document.documentElement.style.getPropertyValue('--brand-pink'),'#11aabb');
  assert.equal(f.w.document.documentElement.style.getPropertyValue('--custom-scrollbar'),'#aa8833 transparent');
  f.$('reset-colors').click();
  await tick();
  assert.deepEqual(f.data.options,{homeImage:'data:image/png;base64,example'});
  assert.equal(f.w.document.documentElement.style.getPropertyValue('--brand-pink'),'');
 }finally{f.dom.window.close();}
});
