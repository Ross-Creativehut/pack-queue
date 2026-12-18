/* Pack queue: sign in, see what can be packed, claim it, print, scan the An Post label, done. */
(function(){
const C=window.LabelCore, CFG=window.PACK_QUEUE||{};
const sb=window.__pqClient||supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const here=location.origin+location.pathname;

let me=null, staff={}, orders=[], view='queue', pending=[], pseq=0, channel=null, loading=null, lastLoad=0;

/* ---------- small helpers ---------- */
function toast(t,err){const d=document.createElement('div');d.textContent=t;if(err)d.className='err';$('toast').prepend(d);setTimeout(()=>d.remove(),err?9000:4500)}
const errText=e=>{const m=(e&&(e.message||e.error_description||e.msg))||String(e);
  if(/Database error saving new user/i.test(m))return 'That email isn’t on the staff list.';
  if(/Already claimed: (.+)/.test(m))return m.replace(/Already claimed: (.+)/,'$1 already took this one.');
  if(/Already packed/.test(m))return 'This order has already been packed.';
  if(/Already held/.test(m))return 'This order is on hold.';
  return m};
const nameOf=e=>e?(staff[e]&&staff[e].name)||e.split('@')[0]:'';
const first=n=>(n||'').split(' ')[0];
function ago(t){if(!t)return'';const s=(Date.now()-new Date(t))/1000;
  if(s<60)return'just now';if(s<3600)return Math.round(s/60)+' min ago';if(s<86400)return Math.round(s/3600)+' h ago';
  return new Date(t).toLocaleDateString('en-IE',{day:'numeric',month:'short'})}
const clock=t=>t?new Date(t).toLocaleTimeString('en-IE',{hour:'2-digit',minute:'2-digit'}):'';
const town=o=>{const a=o.address_lines||[];return a.length>1?a[a.length-1]:''};
const itemCount=o=>{const r=o.lines||[];const q=r.reduce((n,x)=>n+(x.qty||0),0);return r.length?r.length+' line'+(r.length>1?'s':'')+(q?' · '+(+q.toFixed(2))+' items':''):'No items listed'};
const startOfToday=()=>{const d=new Date();d.setHours(0,0,0,0);return d.toISOString()};
const labelOf=(o,i,n)=>({lines:o.address_lines||[],eircode:o.eircode||'',country:o.country||'Ireland',order:o.order_number,parcel:i||1,parcels:n||1});
// How many address labels (one per parcel) each order needs. Remembered while the page is open.
const labelCount={};
const countOf=n=>Math.max(1,Math.min(20,parseInt(labelCount[n],10)||1));

/* An Post tracking numbers follow UPU S10: 2 letters, 8 digits, a check digit, 2 letters (e.g. LF013240044IE). */
function trackingCheck(raw){
  const t=(raw||'').toUpperCase().replace(/[^0-9A-Z]/g,'');
  if(!t)return{t,ok:false,msg:''};
  if(!/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(t))return{t,ok:false,msg:'That isn’t an An Post tracking number. It should look like LF013240044IE.'};
  const d=t.slice(2,10).split('').map(Number),w=[8,6,4,2,3,5,9,7];
  let c=11-d.reduce((s,x,i)=>s+x*w[i],0)%11;if(c===10)c=0;if(c===11)c=5;
  if(c!==+t[10])return{t,ok:false,soft:true,msg:'The check digit doesn’t match, so it may have scanned wrongly. Scan it again, or save it anyway if it matches the label.'};
  return{t,ok:true,msg:''};
}

/* ---------- auth ---------- */
async function start(){
  const {data:{session}}=await sb.auth.getSession();
  sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_IN'&&!me)boot(s);if(ev==='SIGNED_OUT')showSignin()});
  if(session)boot(session);else showSignin();
}
function showSignin(){me=null;hideAll();$('signin').hidden=false;$('nav').hidden=true;$('who').hidden=true;if(channel){sb.removeChannel(channel);channel=null}}
function hideAll(){['signin','notStaff','queue','release'].forEach(id=>$(id).hidden=true)}
async function boot(session){
  const {data,error}=await sb.rpc('me');
  const row=Array.isArray(data)?data[0]:data;
  if(error||!row||!row.email){hideAll();$('notStaff').hidden=false;$('nsEmail').textContent=session.user.email;$('who').hidden=false;$('whoName').textContent=session.user.email;return}
  me=row;$('whoName').textContent=me.name;$('who').hidden=false;$('nav').hidden=false;$('navRelease').hidden=!me.can_release;
  const st=await sb.from('staff').select('email,name,can_release');(st.data||[]).forEach(s=>staff[s.email]=s);
  history.replaceState(null,'',here+location.search);
  show(location.hash==='#release'&&me.can_release?'release':'queue');
  await load();
  channel=sb.channel('orders-live').on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>load()).subscribe(s=>{$('live').textContent=s==='SUBSCRIBED'?'Updates live as people claim and pack.':''});
}
$('google').onclick=async()=>{const {error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:here,queryParams:{prompt:'select_account'}}});if(error)$('signinMsg').textContent=errText(error)};
$('emailForm').onsubmit=async e=>{e.preventDefault();const email=$('email').value.trim().toLowerCase();if(!email)return;
  $('signinMsg').textContent='Sending…';
  const {error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:here}});
  $('signinMsg').textContent=error?errText(error):'Check your inbox for a sign-in link from Supabase. Open it on this device.'};
$('signOut').onclick=async()=>{await sb.auth.signOut();showSignin()};

/* ---------- views ---------- */
function show(v){view=v;hideAll();$(v).hidden=false;
  document.querySelectorAll('#nav [data-view]').forEach(b=>b.removeAttribute('aria-current'));
  document.querySelectorAll('#nav [data-view]').forEach(b=>{if(b.dataset.view===v)b.setAttribute('aria-current','page')});
  if(v==='release')renderPending();else render();}
$('nav').onclick=e=>{const b=e.target.closest('[data-view]');if(b){show(b.dataset.view);history.replaceState(null,'',b.dataset.view==='release'?'#release':here)}};

/* ---------- data ---------- */
async function load(){
  if(loading)return loading;
  loading=(async()=>{
    const {data,error}=await sb.from('orders').select('*').or('state.in.(released,claimed,held),packed_at.gte.'+startOfToday()+',unleashed_state.eq.pending').order('released_at',{ascending:true});
    if(error)toast('Couldn’t load the queue: '+errText(error),true);else{orders=data||[];lastLoad=Date.now()}
    render();if(view==='release')renderPending(true);
  })();
  try{await loading}finally{loading=null}
}
setInterval(()=>{if(me&&Date.now()-lastLoad>55000)load()},60000);
document.addEventListener('visibilitychange',()=>{if(me&&!document.hidden)load()});

async function call(fn,args,okMsg){
  const {data,error}=await sb.rpc(fn,args);
  if(error){toast(errText(error),true);await load();return null}
  if(okMsg)toast(okMsg);await load();return data==null?true:data;
}

/* ---------- editing (managers) ---------- */
const editing={};
const lines=v=>v.split('\n').map(x=>x.trim()).filter(Boolean);
function rowE(o,acts,meta){
  if(editing[o.order_number])return editForm(o);
  return row(o,acts+(me.can_release?'<button type="button" class="quiet small" data-act="edit" data-o="'+esc(o.order_number)+'">Edit</button>':''),meta);
}
function editForm(o){
  const on=esc(o.order_number),id='ed-'+on.replace(/[^\w-]/g,'_'),packed=o.state==='packed';
  return '<form class="edit" data-edit="'+on+'"><div class="top"><span class="o">'+on+'</span><span class="hint">'+esc({released:'Ready to pack',claimed:'Being packed by '+nameOf(o.claimed_by),held:'On hold',packed:'Packed'}[o.state]||o.state)+'</span></div>'+
   '<div class="editGrid"><div><label for="'+id+'-a">Delivery address</label><textarea id="'+id+'-a" name="address" spellcheck="false">'+esc((o.address_lines||[]).join('\n'))+'</textarea></div>'+
   '<div><label for="'+id+'-c">Customer</label><input id="'+id+'-c" name="customer" value="'+esc(o.customer||'')+'">'+
   '<div class="two"><div><label for="'+id+'-e">Eircode</label><input id="'+id+'-e" name="eircode" value="'+esc(o.eircode||'')+'" autocomplete="off"></div><div><label for="'+id+'-y">Country</label><input id="'+id+'-y" name="country" value="'+esc(o.country||'Ireland')+'"></div></div>'+
   '<label for="'+id+'-r">Reference</label><input id="'+id+'-r" name="ref" value="'+esc(o.customer_ref||'')+'">'+
   '<label for="'+id+'-n">Note for the packer</label><input id="'+id+'-n" name="notes" value="'+esc(o.notes||'')+'">'+
   (packed?'<label for="'+id+'-t">Tracking numbers, one per line</label><textarea id="'+id+'-t" name="tracking" class="short" spellcheck="false">'+esc(tracksOf(o).join('\n'))+'</textarea>':'')+
   '</div></div><div class="editActs"><button type="submit" class="pri">Save</button><button type="button" data-act="editcancel" data-o="'+on+'">Cancel</button><button type="button" class="quiet danger" data-act="delete" data-o="'+on+'">Delete order</button></div></form>';
}
document.addEventListener('submit',async e=>{const f=e.target.closest('[data-edit]');if(!f)return;e.preventDefault();
  const n=f.dataset.edit,v=k=>(f.elements[k]?f.elements[k].value:'').trim(),b=f.querySelector('[type=submit]');b.disabled=true;
  const addr=lines(f.elements.address.value);
  const r=await call('update_order',{p_order:n,p_customer:v('customer')||addr[0]||'',p_address:addr,p_eircode:C.fmtEir(v('eircode')),p_country:v('country')||'Ireland',
    p_notes:v('notes'),p_ref:v('ref'),p_tracking:f.elements.tracking?lines(f.elements.tracking.value.toUpperCase()).map(t=>t.replace(/[^0-9A-Z]/g,'')):null});
  b.disabled=false;if(r){delete editing[n];toast(n+' saved.');render()}});

/* ---------- queue rendering ---------- */
const scanState={};  // order -> {value,msg,soft}
function render(){
  if(!me||view!=='queue')return;
  const mine=orders.filter(o=>o.state==='claimed'&&o.claimed_by===me.email);
  const ready=orders.filter(o=>o.state==='released');
  const others=orders.filter(o=>o.state==='claimed'&&o.claimed_by!==me.email);
  const held=orders.filter(o=>o.state==='held');
  const packed=orders.filter(o=>o.state==='packed'&&o.packed_at>=startOfToday()).sort((a,b)=>new Date(b.packed_at)-new Date(a.packed_at));
  const toEnter=me.can_release?orders.filter(o=>o.state==='packed'&&o.tracking_number&&o.unleashed_state==='pending').sort((a,b)=>new Date(a.packed_at)-new Date(b.packed_at)):[];
  $('ulWrap').hidden=!toEnter.length;$('nUl').textContent=toEnter.length;
  $('ul').innerHTML=toEnter.map(ulCard).join('');
  const focused=document.activeElement&&document.activeElement.dataset.scan;
  const focusedCount=document.activeElement&&document.activeElement.dataset.count;
  $('mine').innerHTML=mine.map(o=>editing[o.order_number]?editForm(o):card(o)).join('');
  $('nReady').textContent=ready.length;$('nClaimed').textContent=others.length;$('nHeld').textContent=held.length;$('nPacked').textContent=packed.length;
  $('ready').innerHTML=ready.length?ready.map(o=>rowE(o,'<button type="button" class="pri" data-act="claim" data-o="'+esc(o.order_number)+'">Pack this</button>'+(me.can_release?'<button type="button" class="quiet small" data-act="hold" data-o="'+esc(o.order_number)+'">Hold</button>':''),'Released '+ago(o.released_at)+(o.released_by?' by '+first(nameOf(o.released_by)):''))).join(''):'<p class="empty">Nothing waiting. Gerry or Ross releases orders when they can go out.</p>';
  $('claimed').innerHTML=others.length?others.map(o=>rowE(o,me.can_release?'<button type="button" class="quiet small" data-act="handback" data-o="'+esc(o.order_number)+'">Put back in queue</button>':'','<b>'+esc(nameOf(o.claimed_by))+'</b> since '+clock(o.claimed_at)+(o.print_count?' · label printed':''))).join(''):'<p class="empty">No one else is packing right now.</p>';
  $('heldWrap').hidden=!held.length;
  $('held').innerHTML=held.map(o=>rowE(o,me.can_release?'<button type="button" class="small" data-act="reopen" data-o="'+esc(o.order_number)+'">Release again</button>':'','On hold')).join('');
  $('packed').innerHTML=packed.length?packed.map(o=>rowE(o,'','Packed by '+esc(first(nameOf(o.packed_by)))+' at '+clock(o.packed_at)+' · '+(tracksOf(o).length?'<b>'+tracksOf(o).map(esc).join(', ')+'</b>'+(tracksOf(o).length>1?' ('+tracksOf(o).length+' parcels)':''):'no tracking')+(o.unleashed_state==='synced'?' · <span class="ulOk">In Unleashed</span>':''))).join(''):'<p class="empty">Nothing packed yet today.</p>';
  if(focusedCount){const el=document.querySelector('[data-count="'+CSS.escape(focusedCount)+'"]');if(el)el.focus()}
  if(focused){const el=document.querySelector('[data-scan="'+CSS.escape(focused)+'"]');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}}
  else if(mine.length===1&&mine[0].print_count>0){const el=document.querySelector('[data-scan]');if(el&&!document.activeElement.closest('input,textarea'))el.focus()}
}
/* Shipment details for Gerry to paste into Unleashed, one copy button per field. */
const dmy=t=>new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'});
function ulCard(o){
  const on=esc(o.order_number);
  const f=(label,val)=>'<div class="ulF"><span class="m">'+label+'</span><code>'+esc(val)+'</code><button type="button" class="small" data-act="copy" data-v="'+esc(val)+'">Copy</button></div>';
  return '<div class="ulCard"><div class="ulHead"><span class="o">'+on+'</span><span class="m">'+esc(o.customer||'')+' · packed by '+esc(first(nameOf(o.packed_by)))+' '+ago(o.packed_at)+'</span></div>'+
    '<div class="ulFields">'+f('Order',o.order_number)+f(tracksOf(o).length>1?'Tracking numbers ('+tracksOf(o).length+' parcels)':'Tracking number',tracksOf(o).join(', '))+f('Shipping company','An Post')+f('Dispatch date',dmy(o.packed_at))+'</div>'+
    '<div class="a"><button type="button" class="pri" data-act="ulDone" data-o="'+on+'">Done in Unleashed</button></div></div>';
}
function row(o,acts,meta){
  return '<div class="row'+(o.claimed_by===me.email&&o.state==='claimed'?' mineRow':'')+'"><span class="o">'+esc(o.order_number)+'</span>'+
    '<span class="c"><b>'+esc(o.customer||'')+'</b><span class="m">'+esc([town(o),C.fmtEir(o.eircode||'')].filter(Boolean).join(' · '))+' · '+esc(itemCount(o))+'</span><span class="m">'+meta+'</span></span>'+
    '<span class="a">'+acts+'</span></div>';
}
function card(o){
  const s=scanState[o.order_number]||{},on=esc(o.order_number),got=(s.list||[]).length,want=countOf(o.order_number);
  const addr=[...(o.address_lines||[]),C.fmtEir(o.eircode||''),C.isIE(o.country)?'':o.country].filter(Boolean).join('\n');
  const items=(o.lines||[]).length?'<table class="items"><thead><tr><th class="q">Qty</th><th>Item</th></tr></thead><tbody>'+o.lines.map(r=>'<tr><td class="q">'+esc(r.qty==null?'':+(+r.qty).toFixed(2))+'</td><td><b>'+esc(r.code)+'</b><br>'+esc(r.desc)+((r.parts||[]).length?'<ul class="parts">'+r.parts.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'')+'</td></tr>').join('')+'</tbody></table>':'<p class="hint">No item lines were read from the packing slip. Use the printed slip.</p>';
  return '<article class="card" aria-label="Your order '+on+'"><div class="top"><h2>'+on+'</h2><span class="hint">You took this at '+clock(o.claimed_at)+(o.customer_ref?' · Ref '+esc(o.customer_ref):'')+'</span></div>'+
  '<div class="cardGrid"><div><div class="addr">'+esc(addr)+'</div>'+(o.notes?'<div class="notes"><b>Note:</b> '+esc(o.notes)+'</div>':'')+'</div><div>'+items+'</div></div>'+
  '<div class="steps">'+
   '<div class="step"><span class="n">1</span><label class="count" for="cnt-'+on+'">Parcels <input id="cnt-'+on+'" type="number" inputmode="numeric" min="1" max="20" data-count="'+on+'" value="'+countOf(o.order_number)+'"></label><button type="button" class="pri" data-act="printall" data-o="'+on+'">'+(o.print_count?'Print again':'Print packing list and labels')+'</button>'+(o.print_count?'<span class="hint">Printed'+(o.print_count>1?' '+o.print_count+' times':'')+'</span>':'')+'</div>'+
   '<div class="step sub"><span class="hint">One packing list plus an address label for each parcel, all on the label printer.</span><button type="button" class="quiet small" data-act="label" data-o="'+on+'">Labels only</button><button type="button" class="quiet small" data-act="labelpdf" data-o="'+on+'">PDF</button><button type="button" class="quiet small" data-act="slip" data-o="'+on+'">A4 packing slip</button></div>'+
   '<div class="step"><span class="n">2</span><form class="scan" data-form="'+on+'"><label class="sr" for="scan-'+on+'" style="position:absolute;left:-9999px">Tracking number for '+on+'</label><input id="scan-'+on+'" data-scan="'+on+'" autocomplete="off" spellcheck="false" placeholder="'+(want>1?'Scan parcel '+Math.min(got+1,want)+' of '+want:'Scan the An Post label')+'" value="'+esc(s.value||'')+'"><button type="button" class="pri" data-act="finish" data-o="'+on+'">Packed</button></form>'+
   (got?'<div class="scanned">'+s.list.map((t,i)=>'<span class="chip">'+(want>1||got>1?'<span class="m">'+(i+1)+'</span> ':'')+esc(t)+'<button type="button" class="x" data-act="unscan" data-o="'+on+'" data-i="'+i+'" aria-label="Remove '+esc(t)+'">×</button></span>').join('')+'</div>':'')+
   (s.msg?'<div class="scanMsg '+(s.info?'info':s.soft?'warn':'bad')+'" role="alert">'+esc(s.msg)+(s.soft?' <button type="button" class="small" data-act="forcepack" data-o="'+on+'">Save anyway</button>':'')+'</div>':'')+'</div>'+
  '</div>'+
  '<div class="minor"><button type="button" class="quiet small" data-act="notrack" data-o="'+on+'">Packed, no tracking number</button><button type="button" class="quiet small" data-act="handback" data-o="'+on+'">I can’t pack this, put it back</button>'+(me.can_release?'<button type="button" class="quiet small" data-act="edit" data-o="'+on+'">Edit order</button>':'')+'</div></article>';
}

/* ---------- queue actions ---------- */
const find=n=>orders.find(o=>o.order_number===n);
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b||!me)return;
  const n=b.dataset.o,o=find(n),act=b.dataset.act;
  if(b.disabled)return;b.disabled=true;
  try{
    if(act==='claim'){const r=await call('claim_order',{p_order:n});if(r){toast('It’s yours. Set the number of parcels, then print.');window.scrollTo({top:0,behavior:'smooth'})}}
    else if(act==='hold'){if(confirmInline(b,'Hold '+n+'?'))await call('set_hold',{p_order:n,p_hold:true},n+' is on hold.')}
    else if(act==='reopen')await call('set_hold',{p_order:n,p_hold:false},n+' is back in the queue.');
    else if(act==='handback'){if(confirmInline(b,'Put '+n+' back?'))await call('hand_back',{p_order:n},n+' is back in the queue.')}
    else if(act==='printall'&&o)await printAll(o);
    else if(act==='label'&&o)await printLabel(o);
    else if(act==='labelpdf'&&o)await labelPdf(o);
    else if(act==='slip'&&o)await printSlip(o);
    else if(act==='notrack'){if(confirmInline(b,'No tracking for '+n+'?'))await pack(n,'',true)}
    else if(act==='copy'){await copyText(b.dataset.v);const t=b.textContent;b.textContent='Copied';setTimeout(()=>{if(b.isConnected)b.textContent=t},1500)}
    else if(act==='ulDone')await call('record_unleashed_sync',{p_order:n,p_ok:true,p_detail:'Entered in Unleashed by '+me.name},n+' ticked off.');
    else if(act==='finish'){const i=document.querySelector('[data-scan="'+CSS.escape(n)+'"]');await pack(n,i?i.value:'',false,false,true)}
    else if(act==='edit'){editing[n]=true;render();const t=document.querySelector('[data-edit="'+CSS.escape(n)+'"] textarea');if(t)t.focus()}
    else if(act==='editcancel'){delete editing[n];render()}
    else if(act==='delete'){if(confirmInline(b,'Delete '+n+' for good?')){delete editing[n];delete scanState[n];await call('delete_order',{p_order:n},n+' deleted.')}}
    else if(act==='unscan'){const st=scanState[n];if(st&&st.list){st.list.splice(+b.dataset.i,1);st.msg='';st.warnedCount=false;render()}}
    else if(act==='forcepack')await pack(n,(scanState[n]||{}).value,false,true);
  }finally{b.disabled=false}
});
async function copyText(v){
  try{await navigator.clipboard.writeText(v)}
  catch{const t=document.createElement('textarea');t.value=v;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();document.execCommand('copy');t.remove()}
}
// Two-tap confirm without a dialog: first tap arms the button, second tap within 4 s does it.
function confirmInline(b,txt){
  if(b.dataset.armed){delete b.dataset.armed;return true}
  const old=b.textContent;b.dataset.armed='1';b.textContent=txt+' Tap again';
  setTimeout(()=>{if(b.isConnected&&b.dataset.armed){delete b.dataset.armed;b.textContent=old}},4000);return false;
}
// Enter (what the scanner sends) adds a tracking number; only the Packed button finishes the order.
document.addEventListener('submit',e=>{const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();const n=f.dataset.form;
  pack(n,f.querySelector('input').value)});
document.addEventListener('input',e=>{const c=e.target.closest('[data-count]');if(c){labelCount[c.dataset.count]=c.value;return}
  const i=e.target.closest('[data-scan]');if(i){const s=scanState[i.dataset.scan]||(scanState[i.dataset.scan]={});s.value=i.value;s.msg='';s.soft=false;s.info=false}});

const tracksOf=o=>(o.tracking_numbers&&o.tracking_numbers.length)?o.tracking_numbers:(o.tracking_number?[o.tracking_number]:[]);
async function pack(n,raw,noTracking,force,finish){
  const s=scanState[n]||(scanState[n]={});s.list=s.list||[];
  const say=(m,soft,info)=>{s.msg=m;s.soft=!!soft;s.info=!!info;render()};
  if(!noTracking){
    const k=trackingCheck(raw);
    if(k.t){
      s.value=k.t;
      if(!k.ok&&!(force&&k.soft))return say(k.msg,k.soft);
      if(s.list.includes(k.t)){s.value='';return say('You’ve already scanned '+k.t+' for this order.')}
      const other=orders.find(o=>o.order_number!==n&&tracksOf(o).includes(k.t));
      if(other)return say('That tracking number is already on '+other.order_number+'. Check you scanned the right label.');
      s.list.push(k.t);s.value='';s.warnedCount=false;
    }else if(!s.list.length)return say('Scan the barcode on the An Post label first.');
    const want=countOf(n),got=s.list.length;
    // A scan only adds the tracking number; the packer presses Packed to finish.
    if(!finish)return say(want>1?(got<want?'Parcel '+got+' of '+want+' scanned. Scan the next label.':'All '+want+' parcels scanned. Press Packed when you’re done.'):'Tracking number added. Press Packed when the order is ready.',false,true);
    if(got<want&&!s.warnedCount){s.warnedCount=true;return say('Only '+got+' of '+want+' parcels scanned. Scan the rest, or press Packed again to save with '+got+'.')}
  }
  const o=find(n);
  if(o&&!o.print_count&&!force&&!noTracking&&!s.warnedPrint){s.warnedPrint=true;return say('The address label hasn’t been printed from here. If you made it another way, press Packed again.')}
  const list=noTracking?[]:s.list;
  const r=await call('mark_packed',{p_order:n,p_tracking:noTracking?null:list[0],p_no_tracking:!!noTracking,p_more:list.slice(1)});
  if(r){delete scanState[n];toast(n+' packed'+(noTracking?'.':' with '+list.join(', ')+'.'))}
}

/* ---------- printing ---------- */
function printPages(srcs,css){
  return new Promise(res=>{
    const host=$('printFrameHost');host.innerHTML='';
    const f=document.createElement('iframe');f.title='print';host.appendChild(f);
    const d=f.contentDocument;
    d.open();d.write('<!DOCTYPE html><html><head><style>'+css+'html,body{margin:0;padding:0}img{display:block;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>'+srcs.map(s=>'<img src="'+s+'">').join('')+'</body></html>');d.close();
    const imgs=[...d.images];let left=imgs.length;
    const go=()=>{setTimeout(()=>{try{f.contentWindow.focus();f.contentWindow.print()}catch(e){toast('Printing was blocked by the browser.',true)}res()},60)};
    if(!left)go();imgs.forEach(i=>{if(i.complete){if(--left===0)go()}else i.onload=i.onerror=()=>{if(--left===0)go()}});
  });
}
const LABEL_CSS='@page{size:4in 6in;margin:0}img{width:4in;height:6in}';
function labelPng(o,i,n){const cv=document.createElement('canvas');cv.width=1200;cv.height=1800;C.draw(cv,labelOf(o,i,n));return cv}
// The 4x6 pages for an order: the packing list (if wanted), then one address label per parcel.
function pagesFor(o,withList){
  const n=countOf(o.order_number),out=withList?C.packingList(o).map(cv=>cv.toDataURL('image/png')):[];
  for(let i=1;i<=n;i++)out.push(labelPng(o,i,n).toDataURL('image/png'));
  return out;
}
async function printAll(o){
  const r=await call('record_print',{p_order:o.order_number});if(!r)return;
  await printPages(pagesFor(o,true),LABEL_CSS);
}
async function printLabel(o){
  const r=await call('record_print',{p_order:o.order_number});if(!r)return;
  await printPages(pagesFor(o,false),LABEL_CSS);
}
async function labelPdf(o){
  if(!window.jspdf){toast('The PDF maker didn’t load. Reload the page.',true);return}
  const r=await call('record_print',{p_order:o.order_number});if(!r)return;
  const doc=new jspdf.jsPDF({unit:'in',format:[4,6],orientation:'portrait',compress:true});
  pagesFor(o,true).forEach((src,i)=>{if(i)doc.addPage([4,6],'portrait');doc.addImage(src,'PNG',0,0,4,6,undefined,'FAST')});
  const a=document.createElement('a');a.href=URL.createObjectURL(doc.output('blob'));a.download='Labels '+o.order_number+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function printSlip(o){
  if(o.slip_path){
    toast('Getting the packing slip…');
    const {data,error}=await sb.storage.from('slips').download(o.slip_path);
    if(!error&&data){
      try{const pages=await C.renderPages(new Uint8Array(await data.arrayBuffer()),o.slip_pages,2);
        if(pages.length){await printPages(pages.map(p=>p.src),'@page{size:A4;margin:8mm}img{width:100%;height:auto;max-height:280mm;object-fit:contain}');return}}
      catch(e){}
    }
    toast('Couldn’t open the stored packing slip, so printing a simple one instead.',true);
  }
  // Fallback: a plain A4 packing list built from the order details.
  const w=1240,h=1754,cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#000';
  x.font='800 56px "Inter Tight",Arial';x.fillText('Packing list',90,140);x.font='400 34px "Inter Tight",Arial';x.fillText(o.order_number+(o.customer_ref?'   Ref '+o.customer_ref:''),90,195);
  x.font='700 28px Manrope,Arial';x.fillText('Deliver to',90,280);x.font='400 30px Manrope,Arial';
  let y=325;[...(o.address_lines||[]),C.fmtEir(o.eircode||'')].filter(Boolean).forEach(t=>{x.fillText(t,90,y);y+=42});
  if(o.notes){y+=20;x.font='700 28px Manrope,Arial';x.fillText('Note: ',90,y);x.font='400 28px Manrope,Arial';x.fillText(o.notes.slice(0,80),180,y);y+=40}
  y+=40;x.font='700 26px Manrope,Arial';x.fillText('Qty',90,y);x.fillText('Code',200,y);x.fillText('Description',470,y);y+=14;x.fillRect(90,y,1060,2);y+=44;
  x.font='400 26px Manrope,Arial';
  (o.lines||[]).forEach(r=>{if(y>h-200)return;x.fillText(r.qty==null?'':String(+(+r.qty).toFixed(2)),90,y);x.fillText(r.code||'',200,y,250);x.fillText(r.desc||'',470,y,680);y+=44;
    (r.parts||[]).forEach(t=>{if(y>h-200)return;x.fillText('• '+t,500,y,650);y+=40})});
  y=h-160;x.font='400 26px Manrope,Arial';x.fillText('Packed by: ________________________     Date: ______________',90,y);
  await printPages([cv.toDataURL('image/png')],'@page{size:A4;margin:0}img{width:210mm;height:297mm}');
}

/* ---------- release (managers) ---------- */
$('drop').onclick=()=>$('file').click();
$('drop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
$('file').onchange=e=>{readSlips(e.target.files);e.target.value=''};
['dragenter','dragover'].forEach(t=>$('drop').addEventListener(t,e=>{e.preventDefault();$('drop').classList.add('over')}));
['dragleave','drop'].forEach(t=>$('drop').addEventListener(t,e=>{e.preventDefault();$('drop').classList.remove('over')}));
$('drop').addEventListener('drop',e=>readSlips(e.dataTransfer.files));
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{e.preventDefault();if(view==='release'&&e.dataTransfer.files.length&&!e.target.closest('#drop'))readSlips(e.dataTransfer.files)});

async function sha256(buf){const h=await crypto.subtle.digest('SHA-256',buf);return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function readSlips(files){
  const pdfs=[...files].filter(f=>/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name));
  if(!pdfs.length){toast('Those weren’t PDF files.',true);return}
  for(const f of pdfs){
    try{
      const {orders:os,data}=await C.parseSlip(f);
      const file={name:f.name,data,hash:await sha256(data),path:null};
      for(const o of os){
        const p={id:++pseq,file,pages:o.pages,order:o.order||'',lines:o.lines||[],eircode:o.eircode||'',country:o.country||'Ireland',rows:o.rows||[],notes:o.notes||'',ref:o.ref||'',error:o.error};
        if(pending.some(x=>x.order&&x.order===p.order))continue;
        p.pick=!p.error&&C.check(p).lvl!=='bad'&&!['packed','claimed'].includes((find(p.order)||{}).state);
        pending.push(p);
      }
    }catch(e){toast(f.name+': '+(e.message||'couldn’t open this PDF'),true)}
  }
  renderPending();
}
function renderPending(keepFocus){
  if(view!=='release')return;
  const act=document.activeElement,aid=act&&act.id,pos=act&&act.selectionStart;
  $('pending').innerHTML=pending.map(p=>{
    const k=C.check(p),ex=find(p.order),st=ex?{released:'Already in the queue. Releasing again updates it.',claimed:nameOf(ex.claimed_by)+' is packing this now.',held:'On hold. Releasing puts it back in the queue.',packed:'Already packed today'+(ex.tracking_number?' ('+ex.tracking_number+')':'')+'.'}[ex.state]:'';
    const head=p.error?'<span class="chip bad">No address found</span>':'<span class="chip '+k.lvl+'">'+({ok:'Address OK',warn:'Check address',bad:'Needs fixing'})[k.lvl]+'</span>';
    return '<div class="pend'+(p.pick?'':' off')+'"><input type="checkbox" class="pick" data-pick="'+p.id+'" '+(p.pick?'checked':'')+' aria-label="Release '+esc(p.order||'this order')+'">'+
    '<div><h3>'+esc(p.order||'No order number')+' '+head+'</h3><p class="hint">'+esc(p.file.name)+(p.pages.length>1?' · pages '+p.pages.join(', '):'')+' · '+esc(itemCount({lines:p.rows}))+'</p>'+
     (st?'<p class="'+(ex.state==='packed'||ex.state==='claimed'?'bad':'warn')+'"><b>'+esc(st)+'</b></p>':'')+
     (p.error?'<p class="bad">'+esc(p.error)+' Type the address in.</p>':'')+
     '<ul>'+k.c.map(([v,t])=>'<li><i class="'+v+'">'+C.LV[v][1]+'</i><span>'+esc(t)+'</span></li>').join('')+'</ul>'+
     (p.notes?'<p class="hint"><b>Note:</b> '+esc(p.notes)+'</p>':'')+'</div>'+
    '<div class="side"><label for="pl'+p.id+'">Delivery address</label><textarea id="pl'+p.id+'" data-f="lines" data-p="'+p.id+'" spellcheck="false">'+esc(p.lines.join('\n'))+'</textarea>'+
     '<div class="two"><div><label for="pe'+p.id+'">Eircode</label><input id="pe'+p.id+'" data-f="eircode" data-p="'+p.id+'" value="'+esc(p.eircode)+'" autocomplete="off"></div><div><label for="po'+p.id+'">Order number</label><input id="po'+p.id+'" data-f="order" data-p="'+p.id+'" value="'+esc(p.order)+'"></div></div>'+
     '<label for="pc'+p.id+'">Country</label><input id="pc'+p.id+'" data-f="country" data-p="'+p.id+'" value="'+esc(p.country)+'"></div></div>';
  }).join('');
  const n=pending.filter(p=>p.pick).length;
  $('releaseActs').hidden=!pending.length;$('releaseBtn').disabled=!n;
  $('releaseBtn').textContent=n?'Release '+n+' order'+(n>1?'s':'')+' to the queue':'Tick the orders to release';
  if(aid){const el=$(aid);if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch(e){}}}
}
$('pending').addEventListener('input',e=>{
  const t=e.target,p=pending.find(x=>x.id==t.dataset.p);if(!p)return;
  const f=t.dataset.f;
  if(f==='lines')p.lines=t.value.split('\n').map(s=>s.trim()).filter(Boolean);
  else if(f)p[f]=t.value.trim();
  if(f==='country'&&!p.country)p.country='Ireland';
  clearTimeout(renderPending.t);renderPending.t=setTimeout(renderPending,350);
});
$('pending').addEventListener('change',e=>{const c=e.target.closest('[data-pick]');if(c){const p=pending.find(x=>x.id==c.dataset.pick);p.pick=c.checked;renderPending()}
  if(e.target.dataset.f==='eircode'){const p=pending.find(x=>x.id==e.target.dataset.p);if(p&&C.isIE(p.country)){p.eircode=C.fmtEir(p.eircode);renderPending()}}});
$('clearPending').onclick=()=>{pending=[];renderPending()};
$('releaseBtn').onclick=async()=>{
  const list=pending.filter(p=>p.pick);if(!list.length)return;
  for(const p of list){
    if(!p.order){toast('Every order needs an order number.',true);return}
    if(!p.lines.length){toast(p.order+' has no address.',true);return}
    if(C.check(p).lvl==='bad'&&!p.confirmBad){p.confirmBad=true;toast(p.order+' still needs fixing. Press Release again to send it anyway.',true);return}
  }
  const b=$('releaseBtn');b.disabled=true;b.textContent='Releasing…';
  let ok=0;
  for(const p of list){
    if(!p.file.path){
      const path=new Date().toISOString().slice(0,7)+'/'+p.file.hash+'.pdf';
      const up=await sb.storage.from('slips').upload(path,new Blob([p.file.data],{type:'application/pdf'}),{contentType:'application/pdf',upsert:false});
      if(!up.error||/exists|duplicate/i.test(up.error.message||'')||up.error.statusCode==='409')p.file.path=path;
      else toast('Couldn’t store the packing slip for '+p.order+' ('+errText(up.error)+'). Releasing it without the PDF.',true);
    }
    const {error}=await sb.rpc('release_order',{p_order:p.order,p_customer:p.lines[0]||'',p_address:p.lines,p_eircode:C.fmtEir(p.eircode),p_country:p.country||'Ireland',
      p_lines:p.rows,p_source:'upload',p_notes:p.notes||null,p_ref:p.ref||null,p_slip_path:p.file.path,p_slip_pages:p.file.path?p.pages:[]});
    if(error)toast(p.order+': '+errText(error),true);else{ok++;p.done=true}
  }
  pending=pending.filter(p=>!p.done);
  toast(ok+' order'+(ok===1?'':'s')+' released to the queue.');
  await load();renderPending();
};

window.__pq={trackingCheck,get orders(){return orders},get pending(){return pending},load,render};
start().catch(e=>{toast('Couldn’t start: '+errText(e),true)});
})();
