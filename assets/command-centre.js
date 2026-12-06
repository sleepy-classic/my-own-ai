/* Classic Studio — focused home, workflow catalogue, custom shortcuts, projects and AI roles. */
(function(C){
'use strict';
var $=C.$, roles={
 coder:{name:'Coder',tag:'BUILD / DEBUG',summary:'Designs, implements and repairs software.',prompt:'Act as the Coder specialist. Prioritise reliable implementation, clear architecture, security and verification. Use workspace tools rather than only explaining code.'},
 tutor:{name:'Tutor',tag:'LEARN / EXPLAIN',summary:'Explains concepts clearly and adapts to the learner.',prompt:'Act as the Tutor specialist. Explain unfamiliar ideas clearly, break learning into manageable steps and still complete the requested work.'},
 friend:{name:'Friend',tag:'IDEAS / SUPPORT',summary:'A creative, practical partner for plans and ideas.',prompt:'Act as the Friend specialist. Be friendly, thoughtful and practical; explore ideas and turn the strongest direction into useful work.'}
};
var starter=[
 {id:'cc-site',title:'Build a website',note:'A complete responsive website',prompt:'Build a complete, polished and responsive website for this idea. Plan the structure, implement it, read the files back and verify the result.'},
 {id:'cc-game',title:'Make a game',note:'A playable game prototype',prompt:'Build a complete playable browser game with touch and keyboard controls, a real game loop, score and restart. Make it work well on a phone, test available checks and fix issues.'},
 {id:'cc-fix',title:'Fix my code',note:'Inspect, repair and verify',prompt:'Inspect the current workspace, find the actual bug, make the smallest reliable fix, read changed files back and verify the result.'},
 {id:'cc-research',title:'Deep research',note:'Live search with source links',prompt:'Research this topic using live search. Prefer primary sources, compare evidence, include source URLs and flag uncertainty.'}
];
function list(v){return Array.isArray(v)?v:[];}
function getRoles(){return C.load('ccActiveAgent','coder');}
function activeAgent(){var a=getRoles();return roles[a]?a:'coder';}
function memories(){var m=C.load('ccAgentMemory',{});return m&&typeof m==='object'?m:{};}
function workflows(){return C.Shell&&C.Shell.workflows?C.Shell.workflows():[];}
function favs(){return list(C.load('menuFavorites',[]));}
function allShortcuts(){return starter.concat(list(C.load('ccShortcuts',[])));}
function el(tag,cls,text){return C.el(tag,cls,text);}
function btn(label,fn,kind){var b=el('button','cc-btn'+(kind?' '+kind:''),label);b.type='button';b.addEventListener('click',fn);return b;}
function tile(title,desc,icon,actions){var c=el('article','cc-card');var i=el('div','cc-icon-tile');i.appendChild(C.icon(icon||'spark'));c.appendChild(i);c.appendChild(el('h3','',title));c.appendChild(el('p','',desc||''));if(actions){var r=el('div','cc-card-actions');actions.forEach(function(a){r.appendChild(a);});c.appendChild(r);}return c;}
function section(parent,title,action){var s=el('section','cc-section'),h=el('div','cc-section-head');h.appendChild(el('h2','',title));if(action)h.appendChild(action);s.appendChild(h);parent.appendChild(s);return s;}
function page(host,kicker,title,sub){host.textContent='';var root=el('div','cc-page'),ambient=el('div','cc-ambient'),body=el('div','cc-scroll-content');ambient.setAttribute('aria-hidden','true');root.appendChild(ambient);root.appendChild(body);host.appendChild(root);var head=el('header','cc-head'),copy=el('div');copy.appendChild(el('div','cc-kicker',kicker));copy.appendChild(el('h1','',title));copy.appendChild(el('p','',sub));head.appendChild(copy);body.appendChild(head);return body;}
function startChat(prompt){if(C.UI)C.UI.showView('chat');var input=$('#in'),form=$('#composer');if(!input)return;input.value=String(prompt||'');input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();if(form&&form.requestSubmit)setTimeout(function(){form.requestSubmit();},40);}
function projects(){return C.Shell&&C.Shell.projects?C.Shell.projects():[];}
function workflowRun(item){if(C.Shell&&C.Shell.runWorkflow)return C.Shell.runWorkflow(item.id);}
function saveShortcut(title,note,prompt){var a=list(C.load('ccShortcuts',[]));a.unshift({id:'s'+Date.now(),title:title,note:note,prompt:prompt});C.save('ccShortcuts',a.slice(0,50));}
function toggleFav(id){var a=favs();a=a.indexOf(id)>=0?a.filter(function(x){return x!==id;}):[id].concat(a);C.save('menuFavorites',a);}
function versions(){return list(C.load('ccVersions',[]));}
function saveVersion(label){
 var files=C.state.files||{},copy={},bytes=0;Object.keys(files).forEach(function(k){copy[k]=String(files[k]);bytes+=copy[k].length;});
 if(bytes>380000){C.toast('Version not saved: this snapshot is too large for local browser history.');return null;}
 var v={id:'v'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),label:label||'Workspace snapshot',createdAt:Date.now(),project:C.state.proj||'Untitled project',files:copy,bytes:bytes};
 C.save('ccVersions',[v].concat(versions()).slice(0,8));return v;
}
function restore(id){
 var v=versions().filter(function(x){return x.id===id;})[0];if(!v)return;
 if(!confirm('Restore "'+v.label+'" from '+new Date(v.createdAt).toLocaleString()+'? Your current workspace will first be saved as a new version.'))return;
 saveVersion('Before restore');C.state.files=JSON.parse(JSON.stringify(v.files||{}));C.persist();if(C.onFilesChanged)C.onFilesChanged();C.UI.showView('build');C.toast('Version restored');
}
function compare(a,b){var left=a.files||{},right=b.files||{},keys={};Object.keys(left).concat(Object.keys(right)).forEach(function(k){keys[k]=true;});var changed=Object.keys(keys).filter(function(k){return left[k]!==right[k];});alert(changed.length?'Changed files:\n\n'+changed.map(function(k){return (left[k]==null?'+ ':right[k]==null?'- ':'• ')+k;}).join('\n'):'These versions contain identical files.');}
function wrapWorkspace(){
 var W=C.Workspace;if(!W||W._ccWrapped)return;W._ccWrapped=true;
 var write=W.write,remove=W.remove,clear=W.clear;
 W.write=function(path,content){
  var before=JSON.stringify(C.state.files||{});
  if((C.state.files||{})[path]!==String(content))saveVersion('Before '+path);
  var r=write.apply(W,arguments);
  if(before!==JSON.stringify(C.state.files||{}))saveVersion('Updated '+path);
  return r;
 };
 W.remove=function(path){
  if(Object.prototype.hasOwnProperty.call(C.state.files||{},path))saveVersion('Before removing '+path);
  var r=remove.apply(W,arguments);saveVersion('Removed '+path);return r;
 };
 W.clear=function(){
  if(Object.keys(C.state.files||{}).length)saveVersion('Before clearing workspace');
  var r=clear.apply(W,arguments);saveVersion('Cleared workspace');return r;
 };
 var assemble=W.assemble;
 W.assemble=function(){var html=assemble.apply(W,arguments);var code='<script>(function(){var active=false;addEventListener("message",function(e){if(e.data&&e.data.type==="classic-edit-mode")active=!!e.data.active;});addEventListener("click",function(e){if(!active)return;var n=e.target;if(!n||!n.tagName)return;e.preventDefault();e.stopImmediatePropagation();var parts=[],x=n;while(x&&x.nodeType===1&&x!==document.body){var v=x.tagName.toLowerCase();if(x.id){v+="#"+x.id;parts.unshift(v);break;}var p=x.parentElement;if(p){var same=[].filter.call(p.children,function(s){return s.tagName===x.tagName;});if(same.length>1)v+=":nth-of-type("+(same.indexOf(x)+1)+")";}parts.unshift(v);x=p;}parent.postMessage({type:"classic-preview-selection",selector:parts.join(" > "),tag:n.tagName.toLowerCase(),text:(n.innerText||n.textContent||"").trim().slice(0,140)},"*");},true);})();<'+'/script>';return /<\/body>/i.test(html)?html.replace(/<\/body>/i,code+'</body>'):html+code;};
}
function thumb(name){var d=el('div','cc-project-thumb');d.appendChild(el('span','',String(name||'PROJECT').slice(0,28)));return d;}
function renderHome(host){
 if(!host)return;host.textContent='';var root=el('div','cc-page'),ambient=el('div','cc-ambient'),body=el('div','cc-scroll-content');ambient.setAttribute('aria-hidden','true');root.appendChild(ambient);root.appendChild(body);host.appendChild(root);
 var g=C.Shell&&C.Shell.greeting?C.Shell.greeting():{a:'Welcome to Classic',b:'What are we building today?'};
 var head=el('header','cc-head'),greet=el('div');greet.appendChild(el('h1','',(g.a||'Welcome')+'.'));greet.appendChild(el('p','',g.b||'Your workspace, ready to go.'));head.appendChild(greet);body.appendChild(head);
 var hero=el('div','cc-hero'),main=el('div','cc-hero-main');main.appendChild(el('div','cc-kicker','CLASSIC · YOUR BUILD WORKSPACE'));main.appendChild(el('h2','','Make something worth sharing.'));main.appendChild(el('p','','Plan it, build it, test it and improve it — with your projects, AI team and tools organised around the work.'));
 var actions=el('div','cc-hero-actions');actions.appendChild(btn('Start a new build',function(){startChat('Build a complete project for this idea. Make a short plan, then implement the usable version, read the files back, run available checks and fix problems you find. Do not stop after planning.');},'primary'));actions.appendChild(btn('Open project library',function(){C.UI.showView('projects');}));main.appendChild(actions);hero.appendChild(main);
 var brief=el('aside','cc-briefing');var challenges=['Build a one-thumb game prototype.','Improve one part of a project you already started.','Make a tool that removes one repetitive task.','Research a new idea and save the best evidence.','Ship one complete page rather than five unfinished ones.','Add one feature and test the awkward cases.','Turn one useful prompt into a saved shortcut.'];
 var tips=['Start with the smallest version that proves the idea.','Check mobile layout before desktop polish.','Keep credentials out of code and project exports.','Test empty, loading and error states too.','Save a version before a large change.','Use official documentation for unfamiliar APIs.','A clear first action beats a crowded home screen.'];
 var day=Math.floor(Date.now()/86400000);brief.appendChild(el('div','cc-kicker','DAILY BRIEFING · '+new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'short'})));brief.appendChild(el('h3','','A good day to ship.'));brief.appendChild(el('p','',"Today's challenge: "+challenges[day%challenges.length]));brief.appendChild(el('p','','One useful tip: '+tips[(day*3)%tips.length]));brief.appendChild(btn('Start today’s challenge',function(){startChat(challenges[day%challenges.length]+' Plan it, build a usable first version, test it and fix issues.');}));hero.appendChild(brief);body.appendChild(hero);
 var sh=section(body,'Your shortcuts',btn('Edit shortcuts →',function(){C.UI.showView('shortcuts');})),sg=el('div','cc-grid');
 allShortcuts().slice(0,8).forEach(function(s){sg.appendChild(tile(s.title,s.note,'spark',[btn('Run',function(){startChat(s.prompt);},'primary')]));});sh.appendChild(sg);
 var ph=section(body,'Continue building',btn('All projects →',function(){C.UI.showView('projects');})),pg=el('div','cc-grid'),ps=projects().slice(0,4);
 if(!ps.length)ph.appendChild(el('div','cc-empty','No projects yet. Start a build to create your first project.'));
 ps.forEach(function(p){var c=el('article','cc-card');c.appendChild(thumb(p.name));c.appendChild(el('h3','',p.name));c.appendChild(el('p','',(p.threads||1)+' chats · '+(p.lastTitle||'Continue your work')));c.appendChild(btn('Open project',function(){if(p.lastId)C.Shell.switchTo(p.lastId);},'primary'));pg.appendChild(c);});if(ps.length)ph.appendChild(pg);
 var ah=section(body,'Your AI team',btn('Manage agents →',function(){C.UI.showView('studio');})),team=el('div','cc-agent-tabs');
 Object.keys(roles).forEach(function(id){var r=roles[id],b=el('button','cc-agent-tab'+(activeAgent()===id?' on':''));b.type='button';b.appendChild(el('strong','',r.name));b.appendChild(el('small','',r.summary));b.onclick=function(){C.save('ccActiveAgent',id);C.toast(r.name+' agent selected');renderHome(host);};team.appendChild(b);});ah.appendChild(team);
 var more=section(body,'Explore your workspace'),grid=el('div','cc-grid');grid.appendChild(tile('Workflow library','All 100 curated launchers in a separate searchable space.','grid',[btn('Browse workflows',function(){C.UI.showView('workflows');})]));grid.appendChild(tile('Version history','Save, compare and restore previous workspace snapshots.','refresh',[btn('View versions',function(){C.UI.showView('projects');})]));grid.appendChild(tile('Live research','Use Firecrawl search with your own key or another configured search provider.','search',[btn('Open Studio',function(){C.UI.showView('studio');})]));grid.appendChild(tile('Knowledge vault','Keep reusable notes and add them to your next build.','brain',[btn('Open vault',function(){C.UI.showView('studio');})]));more.appendChild(grid);
}
function renderWorkflows(host){
 var body=page(host,'LIBRARY','Workflow library','All 100 launchers, organised into categories. Search, filter and pin the actions you actually use.');var all=workflows(),query='',limit=24;
 var searchrow=el('div','cc-search-row'),search=el('input','cc-input'),select=el('select','cc-select');search.type='search';search.placeholder='Search workflows by task, category or name';search.setAttribute('aria-label','Search workflows');searchrow.appendChild(search);
 ['ALL'].concat(Array.from(new Set(all.map(function(x){return x.group;})))).forEach(function(g){var o=el('option','',g==='ALL'?'All categories':g);o.value=g;select.appendChild(o);});searchrow.appendChild(select);body.appendChild(searchrow);
 var chips=el('div','cc-chip-row'),mode='ALL';['ALL','FAVORITES','RECENT'].forEach(function(v){var b=el('button','cc-chip'+(mode===v?' on':''),v==='ALL'?'All':v==='FAVORITES'?'Saved':'Recent');b.type='button';b.onclick=function(){mode=v;limit=24;paint();};chips.appendChild(b);});body.appendChild(chips);
 var listHost=el('div','cc-workflow-list'),footer=el('div','cc-row'),count=el('span','cc-muted',''),more=btn('Load more',function(){limit+=24;paint();});body.appendChild(listHost);footer.appendChild(count);footer.appendChild(more);body.appendChild(footer);
 function paint(){listHost.textContent='';var q=query.toLowerCase(),fav=favs(),recent=list(C.load('menuRecent',[]));var selected=all.filter(function(w){if(mode==='FAVORITES'&&fav.indexOf(w.id)<0)return false;if(mode==='RECENT'&&recent.indexOf(w.id)<0)return false;if(select.value!=='ALL'&&mode==='ALL'&&w.group!==select.value)return false;return !q||(w.title+' '+w.note+' '+w.group).toLowerCase().indexOf(q)>=0;});
 count.textContent='Showing '+Math.min(limit,selected.length)+' of '+selected.length+' workflows';selected.slice(0,limit).forEach(function(w){var row=el('div','cc-workflow-row'),ic=el('div','cc-icon-tile');ic.appendChild(C.icon(w.icon||'spark'));row.appendChild(ic);var copy=el('div','cc-copy');copy.appendChild(el('strong','',w.title));copy.appendChild(el('small','',w.group+' · '+w.note));row.appendChild(copy);row.appendChild(btn('Run',function(){workflowRun(w);},'primary'));var star=el('button','cc-star'+(fav.indexOf(w.id)>=0?' saved':''),fav.indexOf(w.id)>=0?'★':'☆');star.type='button';star.title='Pin as shortcut';star.onclick=function(){toggleFav(w.id);paint();};row.appendChild(star);listHost.appendChild(row);});more.classList.toggle('hide',selected.length<=limit);chips.querySelectorAll('button').forEach(function(b){var v=b.textContent==='All'?'ALL':b.textContent==='Saved'?'FAVORITES':'RECENT';b.classList.toggle('on',v===mode);});}
 search.addEventListener('input',function(){query=search.value;limit=24;paint();});select.addEventListener('change',function(){mode='ALL';limit=24;paint();});paint();
}
function renderShortcuts(host){
 var body=page(host,'PERSONAL ACTIONS','Your shortcuts','Build a small launchpad from your own prompts and the workflows you use most.');var form=el('section','cc-card');form.appendChild(el('h3','','Create a shortcut'));
 var name=el('input','cc-input'),note=el('input','cc-input'),prompt=el('textarea','cc-textarea'),status=el('p','cc-status','');name.placeholder='Shortcut name';name.maxLength=60;note.placeholder='What does it do?';note.maxLength=120;prompt.placeholder='Tell Classic exactly what this one-tap action should do…';[name,note,prompt,status].forEach(function(x){form.appendChild(x);});
 form.appendChild(btn('Save shortcut',function(){if(!name.value.trim()||!prompt.value.trim()){status.textContent='Add a name and a prompt first.';return;}saveShortcut(name.value.trim(),note.value.trim(),prompt.value.trim());name.value='';note.value='';prompt.value='';status.textContent='Shortcut saved on this device.';renderShortcuts(host);},'primary'));body.appendChild(form);
 var s=section(body,'Your saved shortcuts'),grid=el('div','cc-grid');allShortcuts().forEach(function(x){var acts=[btn('Run',function(){startChat(x.prompt);},'primary')];if(!starter.some(function(y){return y.id===x.id;}))acts.push(btn('Delete',function(){C.save('ccShortcuts',list(C.load('ccShortcuts',[])).filter(function(y){return y.id!==x.id;}));renderShortcuts(host);}));grid.appendChild(tile(x.title,x.note,'spark',acts));});s.appendChild(grid);
 var fav=section(body,'Pinned workflows',btn('Browse library →',function(){C.UI.showView('workflows');})),favGrid=el('div','cc-grid');workflows().filter(function(w){return favs().indexOf(w.id)>=0;}).slice(0,12).forEach(function(w){favGrid.appendChild(tile(w.title,w.note,w.icon,[btn('Run',function(){workflowRun(w);},'primary')]));});if(!favGrid.children.length)fav.appendChild(el('div','cc-empty','No pinned workflows yet. Star any workflow in the library to add it here.'));else fav.appendChild(favGrid);
}
function renderProjects(host){
 var body=page(host,'PROJECT LIBRARY','Your projects','Keep games, apps and experiments together. Snapshots can be compared or restored on this device.');var toolbar=el('div','cc-form-row');
 toolbar.appendChild(btn('New project',function(){var n=prompt('Name your project');if(n&&n.trim())C.Shell.newThread(n.trim());},'primary'));
 toolbar.appendChild(btn('Save current version',function(){var v=saveVersion('Manual checkpoint');C.toast(v?'Version saved':'Version could not be saved');renderProjects(host);}));
 toolbar.appendChild(btn('Open workspace',function(){C.UI.showView('build');}));body.appendChild(toolbar);
 var ps=projects(),grid=el('div','cc-grid');ps.forEach(function(p){
  var c=el('article','cc-card');c.appendChild(thumb(p.name));c.appendChild(el('h3','',p.name));
  c.appendChild(el('p','',(p.threads||1)+' conversations · '+(p.lastTitle||'No messages yet')));
  c.appendChild(btn('Open project',function(){if(p.lastId)C.Shell.switchTo(p.lastId);},'primary'));
  var thread=list(C.load('threads',[])).filter(function(t){return t.id===p.lastId;})[0];
  var previewFiles=thread&&thread.files?Object.keys(thread.files).filter(function(path){return /\.html?$/i.test(path);}):[];
  if(previewFiles.length)c.appendChild(btn('Play / preview',function(){
   C.Shell.switchTo(p.lastId);
   setTimeout(function(){C.UI.showView('build');},120);
  }));
  grid.appendChild(c);
 });
 if(!ps.length)body.appendChild(el('div','cc-empty','Your project library is empty. Start a new project to create your first game or app.'));else body.appendChild(grid);
 var history=section(body,'Version history'),listHost=el('div','cc-version-list'),all=versions();all.forEach(function(v,i){var row=el('div','cc-version');row.appendChild(el('strong','',v.label));row.appendChild(el('small','',v.project+' · '+new Date(v.createdAt).toLocaleString()+' · '+Object.keys(v.files||{}).length+' files'));var acts=el('div','cc-card-actions');acts.appendChild(btn('Restore',function(){restore(v.id);},'primary'));if(i<all.length-1)acts.appendChild(btn('Compare with previous',function(){compare(v,all[i+1]);}));row.appendChild(acts);listHost.appendChild(row);});if(!all.length)listHost.appendChild(el('div','cc-empty','No snapshots yet. Save a version or let Classic create one when it changes files.'));history.appendChild(listHost);
 var publish=section(body,'Publish or share'),box=el('div','cc-card');box.appendChild(el('h3','','Send your project to GitHub'));box.appendChild(el('p','','Connect GitHub, choose a repository and Classic prepares a reviewable pull request on a new branch. Publishing through GitHub Pages happens after that change is merged and deployed.'));box.appendChild(btn('Publish workspace to GitHub',publishGithub,'primary'));publish.appendChild(box);
}
async function publishGithub(){
 if(!window.GH){C.toast('GitHub publishing is unavailable on this page.');return;}var user=await GH.status();if(!user){GH.login();return;}
 var result=await GH.repos(),repos=result.repos||[];if(!repos.length){if(result.installUrl)window.open(result.installUrl,'_blank','noopener');C.toast('Install the GitHub App on a repository, then retry.');return;}
 var choice=prompt('Choose a repository number:\n'+repos.map(function(r,i){return (i+1)+'. '+r.full_name;}).join('\n')),index=Number(choice)-1;if(!Number.isInteger(index)||index<0||index>=repos.length)return;
 var files=Object.keys(C.state.files||{}).map(function(path){return {path:path,content:String(C.state.files[path])};});if(!files.length){C.toast('Your workspace is empty.');return;}
 var tool=GH.tools().filter(function(t){return t.name==='github_open_pull_request';})[0];if(!tool){C.toast('GitHub publishing is unavailable.');return;}
 var resultText=await tool.execute({repo:repos[index].full_name,title:'Publish Classic workspace: '+(C.state.proj||'New project'),description:'Generated from Classic AI. Review the files, then merge to publish through the repository deployment workflow.',files:files});C.toast(String(resultText).slice(0,140));
}
function renderStudio(host){
 var body=page(host,'STUDIO','AI team and tools','Specialist assistants, live research, a reusable knowledge vault and lightweight browser reminders.'),tabs=el('div','cc-tab-row'),content=el('div'),names=['Agents','Research','Knowledge vault','Automations','Quality lab'];body.appendChild(tabs);body.appendChild(content);
 function show(tab){
  tabs.querySelectorAll('button').forEach(function(b){b.classList.toggle('on',b.textContent===tab);});content.textContent='';
  if(tab==='Agents'){
   var team=el('div','cc-agent-tabs');Object.keys(roles).forEach(function(id){var r=roles[id],b=el('button','cc-agent-tab'+(activeAgent()===id?' on':''));b.type='button';b.appendChild(el('strong','',r.name));b.appendChild(el('small','',r.summary));b.onclick=function(){C.save('ccActiveAgent',id);show('Agents');};team.appendChild(b);});content.appendChild(team);
   var m=memories(),area=el('textarea','cc-textarea');area.value=m[activeAgent()]||'';area.placeholder='Private memory for '+roles[activeAgent()].name+'…';content.appendChild(area);content.appendChild(btn('Save '+roles[activeAgent()].name+' memory',function(){m[activeAgent()]=area.value.slice(0,5000);C.save('ccAgentMemory',m);C.toast('Agent memory saved on this device');},'primary'));
   content.appendChild(el('p','cc-inline-note','Personas have different instruction sets and local memories. They use the model currently connected in Setup; they are not separate provider accounts.'));
  }else if(tab==='Research'){
   var card=el('section','cc-card');card.appendChild(el('h3','','Live web research with Firecrawl'));card.appendChild(el('p','','Firecrawl Search uses its documented POST /v2/search API. Add your own Firecrawl key; Classic does not include a shared key.'));
   var key=el('input','cc-input');key.type='password';key.autocomplete='off';key.placeholder='Optional fc-… Firecrawl API key';key.value=C.load('ccFirecrawlKey','');card.appendChild(key);
   card.appendChild(el('p','cc-muted','Try Firecrawl without a key using its limited keyless allowance, or add your own key for your account usage and limits.'));
   card.appendChild(btn('Enable Firecrawl search',function(){C.save('ccFirecrawlKey',key.value.trim());C.save('ccFirecrawlEnabled',true);C.toast(key.value.trim()?'Firecrawl enabled with your key.':'Firecrawl enabled in keyless mode.');},'primary'));
   card.appendChild(btn('Use my other search provider',function(){C.save('ccFirecrawlEnabled',false);C.toast('Firecrawl disabled; Setup search provider will be used.');}));
   var query=el('input','cc-input');query.placeholder='What should Classic research?';card.appendChild(query);var out=el('pre','cc-inline-note','Search results and source URLs appear here.');out.style.whiteSpace='pre-wrap';out.style.maxHeight='420px';out.style.overflow='auto';
   var go=btn('Search with Firecrawl',async function(){if(!query.value.trim())return;go.disabled=true;out.textContent='Searching…';try{var r=await C.Tools.call('web_search',{query:query.value.trim()});out.textContent=r.content||'No results';}catch(e){out.textContent=e.message||'Search failed';}finally{go.disabled=false;}});card.appendChild(go);card.appendChild(out);content.appendChild(card);
   content.appendChild(el('p','cc-muted','Official API reference: https://docs.firecrawl.dev/features/search · A Firecrawl account/key and account credits may be needed. Plan limits can change.'));
  }else if(tab==='Knowledge vault'){
   var notes=list(C.load('ccKnowledge',[])),form=el('section','cc-card');form.appendChild(el('h3','','Save a reusable note'));var title=el('input','cc-input'),bodyText=el('textarea','cc-textarea');title.placeholder='Note title';bodyText.placeholder='A project decision, useful fact or reference…';form.appendChild(title);form.appendChild(bodyText);form.appendChild(btn('Save note',function(){if(!title.value.trim()||!bodyText.value.trim())return;notes.unshift({id:'n'+Date.now(),title:title.value.trim(),body:bodyText.value.trim(),createdAt:Date.now()});C.save('ccKnowledge',notes.slice(0,100));show('Knowledge vault');},'primary'));content.appendChild(form);
   notes.forEach(function(n){var c=el('article','cc-card');c.appendChild(el('h3','',n.title));c.appendChild(el('p','',n.body));c.appendChild(btn('Use in chat',function(){startChat('Use these saved notes as context:\n\n'+n.title+'\n'+n.body);},'primary'));content.appendChild(c);});
  }else if(tab==='Automations'){
   content.appendChild(el('p','cc-inline-note','Reminders run only while Classic is open in this browser. iOS may pause background tabs, so this is not a guaranteed server-side scheduler.'));
   var current=list(C.load('ccAutomations',[])),name=el('input','cc-input'),time=el('input','cc-input'),message=el('textarea','cc-textarea');name.placeholder='Reminder name';time.type='time';message.placeholder='What should Classic remind you to do?';content.appendChild(name);content.appendChild(time);content.appendChild(message);
   content.appendChild(btn('Save daily reminder',function(){if(!name.value.trim()||!time.value||!message.value.trim())return;current.unshift({id:'a'+Date.now(),name:name.value,time:time.value,message:message.value,enabled:true});C.save('ccAutomations',current);show('Automations');},'primary'));
   current.forEach(function(a){var row=el('div','cc-row');row.appendChild(el('span','',a.time+' · '+a.name));row.appendChild(btn('Delete',function(){C.save('ccAutomations',current.filter(function(x){return x.id!==a.id;}));show('Automations');}));content.appendChild(row);});
   content.appendChild(btn('Enable browser notifications',function(){if('Notification'in window)Notification.requestPermission().then(function(x){C.toast('Notification permission: '+x);});else C.toast('Notifications are unavailable here.');}));
  }else{
   content.appendChild(el('p','cc-inline-note','Classic can review workspace files and generate repairs through the selected model. This static browser app does not expose a server terminal or end-to-end browser test runner, so it must say which checks it could not execute.'));
   content.appendChild(btn('Review current build',function(){startChat('Review my current workspace like an independent QA engineer. Read the files, identify functional, accessibility, mobile and security risks, fix clear problems and report which checks you actually ran. Do not claim tests you could not execute.');},'primary'));
  }
 }
 names.forEach(function(n){var b=el('button','cc-chip'+(n==='Agents'?' on':''),n);b.type='button';b.onclick=function(){show(n);};tabs.appendChild(b);});show('Agents');
}
var automationTimer=null;
function startAutomationClock(){if(automationTimer)clearInterval(automationTimer);automationTimer=setInterval(function(){if(document.hidden)return;var n=new Date(),time=String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0'),day=n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');list(C.load('ccAutomations',[])).forEach(function(a){if(!a.enabled||a.time!==time||a.lastFired===day)return;a.lastFired=day;C.save('ccAutomations',list(C.load('ccAutomations',[])).map(function(x){return x.id===a.id?a:x;}));if('Notification'in window&&Notification.permission==='granted')new Notification(a.name,{body:a.message});else C.toast('Reminder: '+a.name);});},30000);}
function instructions(){var id=activeAgent(),r=roles[id],m=memories();return ['ACTIVE SPECIALIST: '+r.name+' — '+r.tag+'. '+r.prompt,m[id]?'PRIVATE MEMORY FOR THIS SPECIALIST: '+m[id]:'','AUTONOMOUS BUILD CONTRACT: For a project request, make a concise visible plan, then continue building in the same response using workspace tools. Read the workspace first. Implement a usable first version, read changed files back, check references and syntax where tools allow, inspect the preview by reasoning from actual source, fix issues found, and only then report. Do not stop after a plan or ask the user to tap between build/test/fix stages. Do not claim a browser runtime test or crash repair unless available tools actually ran it. Save a version before a major rewrite.','QUALITY REVIEW: Use an independent verification pass after implementation. Check the code you changed, likely edge cases and mobile interactions. Separate verified results from checks that could not be run.'];}
function renderPage(name){var map={workflows:'cc-workflows',shortcuts:'cc-shortcuts',projects:'cc-projects',studio:'cc-studio'},host=$('#'+map[name]);if(!host)return;if(name==='workflows')renderWorkflows(host);else if(name==='shortcuts')renderShortcuts(host);else if(name==='projects')renderProjects(host);else renderStudio(host);}
var visual=false;
function setVisual(){var frame=$('#preview')||$('#pvFrame');if(!frame||!frame.contentWindow){C.toast('Open a built preview first.');return;}visual=!visual;frame.contentWindow.postMessage({type:'classic-edit-mode',active:visual},'*');var b=$('#btnVisualEdit');if(b){b.classList.toggle('on',visual);b.textContent=visual?'Stop selecting':'Select in preview';}C.toast(visual?'Tap an element in the preview to edit it':'Preview selection stopped');}
function selection(e){var d=e.data||{};if(d.type!=='classic-preview-selection')return;var frame=$('#preview')||$('#pvFrame');if(!frame||frame.contentWindow!==e.source)return;var request=prompt('Selected '+d.selector+(d.text?' · '+d.text:'')+'\nWhat should change about this element?');if(request&&request.trim())startChat('VISUAL EDIT: The selected element is '+d.selector+' (tag '+d.tag+'). Selected content: '+(d.text||'[none]')+'. Make this precise change: '+request+'. Preserve the rest of the design.');}
function boot(){wrapWorkspace();startAutomationClock();window.addEventListener('message',selection);var b=$('#btnVisualEdit');if(b)b.addEventListener('click',setVisual);['preview','pvFrame'].forEach(function(id){var f=$('#'+id);if(f)f.addEventListener('load',function(){if(visual&&f.contentWindow)f.contentWindow.postMessage({type:'classic-edit-mode',active:true},'*');});});}
C.CommandCentre={renderHome:renderHome,renderPage:renderPage,instructions:instructions,setAgent:function(id){if(roles[id])C.save('ccActiveAgent',id);},saveVersion:saveVersion,startChat:startChat,publish:publishGithub};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(window.C);