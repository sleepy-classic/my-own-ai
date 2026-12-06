/* Classic Accounts — Supabase Auth + private cloud sync.
   Provider API keys intentionally remain local and are never uploaded. */
(function () {
  'use strict';
  var URL = 'https://lwxtgbleoysggleccprd.supabase.co';
  var KEY = 'sb_publishable_FVptZb-QgFyTcqUnt25yuA_98G0Cr-K';
  var client = null, user = null, profile = null, timer = null, busy = false, refreshing = null, cloudLoadedFor = null;
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, txt) { var n=document.createElement(tag); if(cls)n.className=cls; if(txt!=null)n.textContent=txt; return n; }
  function esc(s) { return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function toast(s) { if(window.C && C.toast) C.toast(s); }
  function makeClient() {
    if (!window.supabase || !window.supabase.createClient) return null;
    return window.supabase.createClient(URL, KEY, { auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true } });
  }
  function currentData() {
    var s=window.C && C.state; if(!s)return {};
    var cfg=Object.assign({},s.cfg||{});
    delete cfg.key; delete cfg.keys; delete cfg.pollinationsAppKey;
    return { version:1, turns:s.turns||[], files:s.files||{}, mem:s.mem||[], lessons:s.lessons||[], instr:s.instr||'', proj:s.proj||'', mode:s.mode||'auto', cfg:cfg };
  }
  function hasLocalData() {
    return !!(window.C && C.state && ((C.state.turns||[]).length || Object.keys(C.state.files||{}).length));
  }
  async function cloudSync(force) {
    if(!client || !user || !window.C || !C.state) return;
    var payload=currentData();
    var {error}=await client.from('user_data').upsert({user_id:user.id,data:payload,updated_at:new Date().toISOString()},{onConflict:'user_id'});
    if(error && force) toast('Cloud save failed: '+error.message);
  }
  async function loadCloud() {
    var {data,error}=await client.from('user_data').select('data,updated_at').eq('user_id',user.id).maybeSingle();
    if(error) { toast('Could not load cloud data: '+error.message); return; }
    if(cloudLoadedFor === user.id) return;
    if(!data || !data.data) { cloudLoadedFor = user.id; await cloudSync(true); return; }
    if(hasLocalData()) { cloudLoadedFor = user.id; await cloudSync(false); return; }
    var d=data.data, s=C.state;
    s.turns=Array.isArray(d.turns)?d.turns:[];
    s.files=d.files && typeof d.files==='object'?d.files:{};
    s.mem=Array.isArray(d.mem)?d.mem:[];
    s.lessons=Array.isArray(d.lessons)?d.lessons:[];
    s.instr=typeof d.instr==='string'?d.instr:'';
    s.proj=typeof d.proj==='string'?d.proj:'';
    s.mode=d.mode||'auto';
    if(d.cfg && typeof d.cfg==='object') {
      var safe=Object.assign({},d.cfg);
      delete safe.key; delete safe.keys; delete safe.pollinationsAppKey;
      s.cfg=Object.assign(s.cfg,safe);
    }
    if(C.persist) C.persist();
    cloudLoadedFor = user.id;
    if(typeof C.onCloudDataLoaded === 'function') C.onCloudDataLoaded();
  }
  function modal() {
    var old=$('#accountModal'); if(old)old.remove();
    var m=el('div','modal account-modal'); m.id='accountModal'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true');
    var panel=el('div','sheet account-sheet'); m.appendChild(panel);
    document.body.appendChild(m); m.addEventListener('click',function(e){if(e.target===m)m.remove();});
    return panel;
  }
  function field(parent,label,type,placeholder,value) {
    var wrap=el('label','account-field'); wrap.appendChild(el('span','fl',label));
    var input=el('input'); input.type=type||'text'; input.placeholder=placeholder||''; input.value=value||''; input.autocomplete=type==='password'?'current-password':'off';
    wrap.appendChild(input); parent.appendChild(wrap); return input;
  }
  function button(parent,label,cls,fn) { var b=el('button','btn '+(cls||''),label); b.type='button'; b.addEventListener('click',fn); parent.appendChild(b); return b; }
  function showAuth(mode) {
    var p=modal(); p.appendChild(el('div','account-kicker mono','CLASSIC IDENTITY'));
    p.appendChild(el('h2','',mode==='signup'?'Create your account':'Welcome back'));
    p.appendChild(el('p','sub', 'Your profile, conversations and workspace can follow you between devices.'));
    var name=mode==='signup'?field(p,'Display name','text','How should Classic call you?'):null;
    var email=field(p,'Email address','email','you@example.com');
    var pass=field(p,'Password','password','At least 8 characters');
    var status=el('p','account-status',''); p.appendChild(status);
    var submit=button(p,mode==='signup'?'Create account':'Sign in','',async function(){
      if(busy)return; busy=true; submit.disabled=true; submit.textContent='Please wait…'; status.textContent='';
      try {
        var result=mode==='signup'
          ? await client.auth.signUp({email:email.value.trim(),password:pass.value,options:{data:{display_name:name.value.trim(),full_name:name.value.trim()},emailRedirectTo:location.origin+location.pathname}})
          : await client.auth.signInWithPassword({email:email.value.trim(),password:pass.value});
        if(result.error) throw result.error;
        if(mode==='signup' && !result.data.session) { status.textContent='Check your email to confirm your account, then return here to sign in.'; submit.textContent='Account created'; }
        else { p.closest('.modal').remove(); await refresh(); toast(mode==='signup'?'Account created':'Signed in'); }
      } catch(e) { status.textContent=e.message||'Authentication failed'; }
      finally { busy=false; submit.disabled=false; if(submit.textContent==='Please wait…')submit.textContent=mode==='signup'?'Create account':'Sign in'; }
    });
    button(p,'Continue with Google','ghost',async function(){
      status.textContent='Opening Google…';
      var r=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});
      if(r.error) status.textContent=r.error.message;
    });
    button(p,'Connect GitHub','ghost',function(){
      status.textContent='Redirecting to GitHub…';
      location.href='/api/auth/login';
    });
    var switcher=el('p','account-switch'); switcher.appendChild(document.createTextNode(mode==='signup'?'Already have an account? ':'New to Classic? '));
    var a=el('button','linky',mode==='signup'?'Sign in':'Create one'); a.type='button'; a.onclick=function(){showAuth(mode==='signup'?'login':'signup');}; switcher.appendChild(a); p.appendChild(switcher);
    p.appendChild(el('p','account-foot','Google sign-in requires Google OAuth to be enabled in the Classic AI Supabase project. Email sign-in works independently.'));
  }
  function showProfile() {
    var p=modal(); var avatar=profile && profile.avatar_url;
    var head=el('div','account-profile-head');
    var img=el('div','account-avatar', (profile&&profile.display_name||user.email||'C').slice(0,1).toUpperCase());
    if(avatar){img.textContent='';img.style.backgroundImage='url("'+avatar.replace(/"/g,'%22')+'")';}
    head.appendChild(img); var meta=el('div',''); meta.appendChild(el('div','account-kicker mono','SIGNED IN')); meta.appendChild(el('h2','',profile&&profile.display_name||user.email)); meta.appendChild(el('p','sub',user.email||'')); head.appendChild(meta); p.appendChild(head);
    var display=field(p,'Display name','text','Your name',profile&&profile.display_name);
    var username=field(p,'Username','text','classic_user',profile&&profile.username);
    var bio=field(p,'Bio','text','A little about you',profile&&profile.bio);
    var photo=field(p,'Profile picture URL (optional)','url','https://…',profile&&profile.avatar_url);
    var file=el('input','account-file'); file.type='file'; file.accept='image/png,image/jpeg,image/webp';
    var uploadLabel=el('label','account-field'); uploadLabel.appendChild(el('span','fl','Upload profile picture (max 2 MB)')); uploadLabel.appendChild(file); p.appendChild(uploadLabel);
    var status=el('p','account-status',''); p.appendChild(status);
    button(p,'Save profile','',async function(){
      var un=username.value.trim().toLowerCase();
      if(un && !/^[a-z0-9_]{3,24}$/.test(un)){status.textContent='Username must be 3–24 characters: letters, numbers or underscores.';return;}
      var avatarUrl=photo.value.trim();
      if(file.files[0]){
        var f=file.files[0]; if(f.size>2097152){status.textContent='Image must be 2 MB or smaller.';return;}
        var ext=f.type==='image/png'?'png':f.type==='image/webp'?'webp':'jpg';
        var path=user.id+'/'+Date.now()+'.'+ext;
        var up=await client.storage.from('classic-avatars').upload(path,f,{upsert:true,contentType:f.type});
        if(up.error){status.textContent=up.error.message;return;}
        avatarUrl=client.storage.from('classic-avatars').getPublicUrl(path).data.publicUrl;
      }
      try {
        var r=await client.from('profiles').upsert({id:user.id,username:un||null,display_name:display.value.trim(),bio:bio.value.trim(),avatar_url:avatarUrl||null,updated_at:new Date().toISOString()}).select('*').single();
        if(r.error) throw r.error;
        profile=r.data;
        var updated=await client.auth.updateUser({data:{display_name:display.value.trim()}});
        if(updated.error) throw updated.error;
        showProfile(); toast('Profile saved');
      } catch(e) { status.textContent=e.message||'Could not save profile'; }
    });
    button(p,'Sync this device to your account','ghost',async function(){await cloudSync(true);});
    button(p,'Sign out','ghost',async function(){await cloudSync(false);await client.auth.signOut();$('#accountModal').remove();await refresh();toast('Signed out');});
    p.appendChild(el('p','account-foot','Your provider API keys stay on this device. Classic never uploads them to your account.'));
  }
  async function refresh() {
    if(!client) return;
    if(refreshing) return refreshing;
    refreshing=(async function(){
      var r=await client.auth.getUser();
      var nextUser=r.data&&r.data.user||null;
      if((user&&nextUser&&user.id!==nextUser.id)||(!nextUser&&user)) cloudLoadedFor=null;
      user=nextUser;
      profile=null;
      if(user){
        var q=await client.from('profiles').select('*').eq('id',user.id).maybeSingle();
        profile=q.data||{display_name:user.user_metadata&&user.user_metadata.display_name||''};
        var b=$('#accountBtn'); if(b){b.textContent=profile.display_name||profile.username||'Account';b.title=user.email||'Account';}
        await loadCloud();
        if(timer)clearInterval(timer);
        timer=setInterval(function(){cloudSync(false);},30000);
      } else {
        if(timer)clearInterval(timer);
        var b=$('#accountBtn'); if(b)b.textContent='Sign in';
      }
    })().finally(function(){refreshing=null;});
    return refreshing;
  }
  function init() {
    client=makeClient();
    var params=new URLSearchParams(location.search);
    if(params.get('github')==='connected'){
      toast('GitHub connected');
      params.delete('github');
      var clean=location.pathname+(params.toString()?'?'+params.toString():'')+location.hash;
      history.replaceState({},'',clean);
    }
    var btn=$('#accountBtn');
    if(btn)btn.addEventListener('click',function(){
      if(window.C&&C.Plus&&C.Plus.openProfile){C.Plus.openProfile();return;}
      if(user)showProfile();else showAuth('login');
    });
    if(!client){if(btn)btn.title='Account service unavailable';return;}
    client.auth.onAuthStateChange(function(event,session){
      var next=session&&session.user||null;
      if(user&&next&&user.id!==next.id) cloudLoadedFor=null;
      user=next;
      if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED') setTimeout(refresh,0);
      if(event==='SIGNED_OUT') refresh();
    });
    refresh();
    if(window.C && C.persist){
      var original=C.persist;
      C.persist=function(){original();if(user) {clearTimeout(C._cloudSaveTimer);C._cloudSaveTimer=setTimeout(function(){cloudSync(false);},1800);}};
    }
    window.addEventListener('pagehide',function(){if(user)cloudSync(false);});
  }
  window.C=window.C||{};
  C.Auth={
    showAuth:function(mode){showAuth(mode||'login');},
    showProfile:function(){showProfile();},
    current:function(){return user;}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();