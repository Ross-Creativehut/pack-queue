/* Shared packing slip reader, address checks and 4x6 label drawing (from labels.html). */
(function(){
const LOGO='data:image/png;base64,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';
const KEYS=Object.fromEntries('A92:Ardee/Drogheda/Laytown|Y14:Arklow|A84:Ashbourne|H65:Athenry|N37:Athlone|R14:Athy|K32:Balbriggan|F26:Ballina|H53:Ballinasloe|P31:Ballincollig|F31:Ballinrobe|A75:Ballybay/Castleblayney|A41:Ballyboughal|F35:Ballyhaunis|F56:Ballymote|P72:Bandon|P75:Bantry|H14:Belturbet|R42:Birr|A94:Blackrock/Booterstown/Monkstown|F52:Boyle|A98:Bray|V23:Caherciveen|E21:Cahir|R93:Carlow|A81:Carrickmacross|N41:Carrick-on-Shannon|E32:Carrick-on-Suir|P43:Carrigaline|E25:Cashel|F23:Castlebar|F45:Castlerea|H12:Cavan|P56:Charleville|F12:Claremorris|H71:Clifden|P85:Clonakilty|H23:Clones|E91:Clonmel|P24:Cobh|H16:Cootehill|T12:Cork|T23:Cork|P14:Crookstown|P32:Donoughmore|P47:Dunmanway|T56:Watergrasshill|T34:Whitechurch|R56:Curragh|A63:Delgany/Greystones/Kilcoole/Newcastle/Newtownmountkennedy|F94:Donegal|D01:Dublin 1|D02:Dublin 2|D03:Dublin 3|D04:Dublin 4|D05:Dublin 5|D06:Dublin 6|D6W:Dublin 6W|D07:Dublin 7|D08:Dublin 8|D09:Dublin 9|D10:Dublin 10|D11:Dublin 11|D12:Dublin 12|D13:Dublin 13|D14:Dublin 14|D15:Dublin 15|D16:Dublin 16|D17:Dublin 17|D18:Dublin 18|D20:Dublin 20|D22:Dublin 22|D24:Dublin 24|A86:Dunboyne|A91:Dundalk|X35:Dungarvan|A85:Dunshaughlin/Ratoath|R45:Edenderry|A83:Enfield/Summerhill|V95:Ennis|Y21:Enniscorthy|P61:Fermoy|H91:Galway|A42:Garristown|A96:Glenageary|Y25:Gorey|A82:Kells/Kingscourt/Virginia|R51:Kildare|R95:Kilkenny|V93:Killarney|X42:Kilmacthomas|V35:Kilmallock|V15:Kilrush|P17:Kinsale|V94:Limerick|F92:Letterkenny|F93:Lifford|V31:Listowel|T45:Little Island|N39:Longford|H62:Loughrea|K78:Lucan|K45:Lusk|P12:Macroom|K36:Malahide|P51:Mallow|W23:Maynooth|P25:Midleton|P67:Mitchelstown|H18:Monaghan|W34:Monasterevin|R21:Muine Bheag|N91:Mullingar|W91:Naas|C15:Navan|E45:Nenagh|Y34:New Ross|W12:Newbridge|V42:Newcastle West|A45:Oldtown|R32:Portlaoise|A67:Rathnew/Wicklow|F42:Roscommon|E53:Roscrea|K56:Rush|V14:Shannon|K34:Skerries|P81:Skibbereen|F91:Sligo|K67:Swords|E41:Thurles|E34:Tipperary|V92:Tralee|H54:Tuam|R35:Tullamore|X91:Waterford|F28:Westport|Y35:Wexford|P36:Youghal'.split('|').map(s=>s.split(':')));
const COUNTIES=['Carlow','Cavan','Clare','Cork','Donegal','Dublin','Galway','Kerry','Kildare','Kilkenny','Laois','Leitrim','Limerick','Longford','Louth','Mayo','Meath','Monaghan','Offaly','Roscommon','Sligo','Tipperary','Waterford','Westmeath','Wexford','Wicklow'];
const COUNTRIES=['ireland','republic of ireland','eire','éire','northern ireland','united kingdom','uk','great britain','england','scotland','wales','france','germany','spain','portugal','italy','netherlands','belgium','luxembourg','austria','denmark','sweden','norway','finland','poland','switzerland','united states','usa','canada','australia','new zealand'];
const EIR=/\b(D6W|[ACDEFHKNPRTVWXY]\d{2})\s*([0-9ACDEFHKNPRTVWXY]{4})\b/i;
const cfg={sender:'Creative Hut, Unit 50 Finglas Bus Ctr., D11PR6E',showOrder:true};
const logo=new Image();logo.src=LOGO;
const fmtEir=s=>{const t=(s||'').toUpperCase().replace(/[^0-9A-Z]/g,'');return t.length===7?t.slice(0,3)+' '+t.slice(3):(s||'').trim().toUpperCase()};
const isIE=c=>!c||/^(ireland|republic of ireland|eire|éire|ie)$/i.test(c.trim());

/* ---------- packing slip parsing ---------- */
function segmentsOf(items){
  items.sort((a,b)=>a.y-b.y||a.x-b.x);
  const lines=[];
  for(const it of items){const l=lines.find(l=>Math.abs(l.y-it.y)<3);if(l)l.items.push(it);else lines.push({y:it.y,items:[it]})}
  const segs=[];
  for(const l of lines){l.items.sort((a,b)=>a.x-b.x);let s=null;
    for(const it of l.items){if(s&&it.x-(s.r)<12){s.t+=(it.x-s.r>1.5?' ':'')+it.s;s.r=Math.max(s.r,it.x+it.w)}else{s={t:it.s,x:it.x,r:it.x+it.w,y:l.y};segs.push(s)}}}
  segs.forEach(s=>s.t=s.t.replace(/\s+/g,' ').trim());
  return segs;
}
/* Order number: an Unleashed SO number, else the "Packing Slip # ..." title (web-store orders like creative-h#1936),
   else whatever sits under the "Order Number" column heading. */
function orderOf(segs,all){
  const so=all.match(/\b(SO-\d{3,})\b/);if(so)return so[1];
  const ps=all.match(/packing\s*slip\s*(?:#|no\.?|number)\s*:?\s*([A-Za-z0-9][\w\-#\/.]*)/i);if(ps)return ps[1];
  // Slip v2: a "PACKING SLIP" heading with the order number on the line under it.
  const pt=segs.find(s=>/^packing\s*slip$/i.test(s.t));
  if(pt){const v=segs.filter(s=>s.y>pt.y+2&&s.y<pt.y+40&&s.r>pt.x).sort((a,b)=>a.y-b.y)[0];
    if(v&&/^[A-Za-z0-9][\w\-#\/.]*$/.test(v.t)&&/\d/.test(v.t))return v.t}
  const h=segs.find(s=>/^order\s*(number|no\.?|#)$/i.test(s.t));
  if(h){const below=segs.filter(s=>s.y>h.y+2&&s.y<h.y+40&&s.x<h.r+20&&s.r>h.x-20).sort((a,b)=>a.y-b.y)[0];
    if(below&&/^[A-Za-z0-9][\w\-#\/.]*$/.test(below.t))return below.t}
  return '';
}
function extract(items,pageNo){
  const segs=segmentsOf(items);
  const all=segs.map(s=>s.t).join('\n');
  const order=orderOf(segs,all);
  const LRE=/^(deliver(?:y)?\s*(?:to|address)|ship(?:ping)?\s*(?:to|address))\s*:?\s*(.*)$/i;
  const L=segs.find(s=>LRE.test(s.t)||/^(deliver(y)?(to|address)|shipto|shippingaddress):?$/i.test(s.t.replace(/\s+/g,"")));
  // Some layouts put the first address line on the same line as the label ("Deliver To: Beneavin De La Salle").
  const lead=L?((L.t.match(LRE)||[])[2]||'').trim():'';
  if(!L)return{page:pageNo,order,error:'No "Deliver to" address found on this page.'};
  const below=segs.filter(s=>s.y>L.y+3&&s.y<L.y+40&&Math.abs(s.x-L.x)<8);
  let x0,x1,y0;
  if(below.length){x0=L.x-8;const nb=segs.filter(s=>Math.abs(s.y-L.y)<4&&s.x>L.r+10).map(s=>s.x);x1=nb.length?Math.min(...nb)-5:L.x+320;y0=L.y+3}
  else{x0=lead?L.x+(L.r-L.x)*(L.t.length-lead.length)/L.t.length-4:L.r+2;x1=1e4;y0=lead?L.y+3:L.y-25}
  const stopRe=/^(notes?|order date|order number|customer code|reference number|ln|product code|comments?:?|received date)/i;
  let region=segs.filter(s=>s.x>=x0&&s.x<x1&&s.y>y0).sort((a,b)=>a.y-b.y||a.x-b.x);
  const out=lead?[{y:L.y,t:lead}]:[];let lastY=lead?L.y:null;
  for(const s of region){
    if(stopRe.test(s.t)&&s.y>L.y+3)break;
    if(lastY!=null&&s.y-lastY>45)break;
    if(out.length&&Math.abs(out[out.length-1].y-s.y)<3)out[out.length-1].t+=' '+s.t;else out.push({y:s.y,t:s.t});
    lastY=s.y; if(out.length>12)break;
  }
  return{page:pageNo,order,...cleanup(out.map(o=>o.t))};
}
function cleanup(raw){
  let lines=[],eircode='',country='',attn='';
  for(let t of raw){
    const m=t.match(EIR);
    if(m&&!eircode){eircode=fmtEir(m[1]+m[2]);t=t.replace(m[0],' ')}
    t=t.replace(/\s+/g,' ').replace(/^[,\s]+|[,\s]+$/g,'');
    if(!t)continue;
    const a=t.match(/^(attn|attention|fao|c\/o)\s*[:.]?\s*(.+)$/i);
    if(a){attn=a[2];continue}
    lines.push(t);
  }
  if(lines.length&&COUNTRIES.includes(lines[lines.length-1].toLowerCase()))country=lines.pop();
  // The Attn name can print with its spaces lost ("SineadRaftery"): skip it when it repeats the first line.
  const bare=t=>t.toLowerCase().replace(/\s+/g,'');
  if(attn&&!lines.some(l=>bare(l)===bare(attn)))lines.unshift(attn);
  const seen=new Set();
  lines=lines.filter((t,i)=>{const k=t.toLowerCase();if(seen.has(k))return false;seen.add(k);
    const p=lines[i-1];if(p&&!/\s/.test(t)&&new RegExp('^'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s+\\d','i').test(p))return false;return true});
  return{lines,eircode,country:country||'Ireland'};
}
/* ---------- checks ---------- */
function check(l){
  const c=[],ie=isIE(l.country),lines=l.lines.filter(Boolean),txt=lines.join(' ').toLowerCase();
  if(!lines.length)c.push(['bad','No name or address lines.']);
  else if(lines.length<3)c.push(['bad','Address looks short. It needs a name, a street or building, and a town.']);
  if(ie){
    const e=(l.eircode||'').toUpperCase().replace(/\s/g,'');
    if(!e)c.push(['bad','No Eircode. Look it up on finder.eircode.ie and add it.']);
    else if(!/^(D6W|[ACDEFHKNPRTVWXY]\d{2})[0-9ACDEFHKNPRTVWXY]{4}$/.test(e))c.push(['bad','"'+l.eircode+'" isn’t a valid Eircode format (3 + 4 characters, e.g. D11 PR6E).']);
    else if(!KEYS[e.slice(0,3)])c.push(['bad','Routing key '+e.slice(0,3)+' doesn’t exist. Check the Eircode.']);
    else{
      const towns=KEYS[e.slice(0,3)].split('/');
      const hit=towns.some(t=>txt.includes(t.toLowerCase().replace(/ \d+w?$/,'')));
      c.push(['ok','Eircode '+fmtEir(e)+' is valid ('+towns.join(' / ')+' area)'+(hit?'.':'. The address doesn’t name that town, which is normal for rural addresses. Worth a glance.')]);
    }
    const county=COUNTIES.find(n=>new RegExp('\\b'+n+'\\b','i').test(txt));
    if(county)c.push(['ok','County or city found: '+county+'.']);
    else c.push(['warn','No county in the address. Adding one (e.g. Co. Meath) helps the sorting office.']);
  }else{
    if(!l.eircode&&!/\d/.test(lines.slice(1).join(' ')))c.push(['warn','No postcode for '+l.country+'.']);
    c.push(['ok','Country '+l.country+' will be printed on the label.']);
  }
  if(lines.some(t=>t.length>34))c.push(['warn','A long line will print smaller or wrap. Consider splitting it.']);
  if(lines.length>=3&&!c.some(x=>x[0]==='bad'))c.unshift(['ok','Name and '+(lines.length-1)+' address lines present.']);
  const lvl=c.some(x=>x[0]==='bad')?'bad':c.some(x=>x[0]==='warn')?'warn':'ok';
  return{lvl,c};
}
const LV={ok:['Ready to print','✓'],warn:['Check before printing','!'],bad:['Needs fixing','×']};

/* ---------- label drawing (300 dpi, 4x6 in) ---------- */
function wrap(ctx,t,w){const words=t.split(' '),out=[];let s='';for(const wd of words){const n=s?s+' '+wd:wd;if(ctx.measureText(n).width>w&&s){out.push(s);s=wd}else s=n}if(s)out.push(s);return out}
function draw(cv,l){
  const ctx=cv.getContext('2d'),W=1200,H=1800,M=120,MW=W-2*M;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';
  ctx.font='400 50px "Inter Tight",Arial,sans-serif';ctx.fillText('Delivery Address',M,172);
  const body=l.lines.filter(Boolean).slice();
  if(l.eircode)body.push(fmtEir(l.eircode));
  if(!isIE(l.country))body.push(l.country.toUpperCase());
  const top=230,bottom=cfg.showOrder&&l.order?1390:1440;
  let size=96,rows;
  for(;size>=44;size-=2){ctx.font='800 '+size+'px "Inter Tight","Arial Black",Arial,sans-serif';
    rows=body.flatMap(t=>wrap(ctx,t,MW));
    if(rows.every(r=>ctx.measureText(r).width<=MW)&&rows.length*size*1.42<=bottom-top)break}
  let y=top+size*1.05;
  for(const r of rows){ctx.fillText(r,M,y,MW);y+=size*1.42}
  if(cfg.showOrder&&l.order){ctx.font='400 40px "Inter Tight",Arial,sans-serif';ctx.fillText('Order '+l.order,M,1470)}
  if(l.parcels>1){ctx.font='800 56px "Inter Tight","Arial Black",Arial,sans-serif';ctx.textAlign='right';ctx.fillText('Parcel '+l.parcel+' of '+l.parcels,W-M,1470);ctx.textAlign='left'}
  ctx.font='400 44px "Inter Tight",Arial,sans-serif';ctx.fillText('Sender:',M,1572);
  let fs=44;ctx.font='400 '+fs+'px "Inter Tight",Arial,sans-serif';
  while(ctx.measureText(cfg.sender).width>740&&fs>26){fs-=2;ctx.font='400 '+fs+'px "Inter Tight",Arial,sans-serif'}
  ctx.fillText(cfg.sender,M,1630);
  if(logo.complete&&logo.naturalWidth)ctx.drawImage(logo,880,1543,161,117);
}

/* ---------- 4x6 packing list (300 dpi): what goes in the box, for the label printer ---------- */
function packingList(o){
  const W=1200,H=1800,M=80,QW=170,CX=M+QW+30,CW=W-M-CX;
  const F=(w,s)=>w+' '+s+'px "Inter Tight",Arial,sans-serif';
  const qtyTxt=q=>q==null||q===''?'':String(+(+q).toFixed(2));
  const meas=document.createElement('canvas').getContext('2d');
  // Lay out every row first so the list can run onto more pages when it is long.
  const rows=(o.lines||[]).map(r=>{
    meas.font=F(800,50);const code=wrap(meas,String(r.code||''),CW).slice(0,2);
    meas.font=F(400,42);const desc=wrap(meas,String(r.desc||''),CW).slice(0,4);
    // Assembly contents: each part on its own line, indented under the item.
    meas.font=F(400,38);const parts=(r.parts||[]).flatMap(t=>wrap(meas,String(t),CW-50).map((s,i)=>(i?'':'• ')+s)).slice(0,16);
    return{q:qtyTxt(r.qty),code,desc,parts,h:24+code.length*58+desc.length*50+(parts.length?10+parts.length*46:0)+18};
  });
  const total=(o.lines||[]).reduce((n,r)=>n+(+r.qty||0),0);
  const top0=470,top=340,foot=1560;
  const pages=[];let pg=[],y=top0;
  for(const r of rows){if(pg.length&&y+r.h>foot){pages.push(pg);pg=[];y=top}pg.push(r);y+=r.h}
  pages.push(pg);
  return pages.map((pg,i)=>{
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#000';x.textBaseline='alphabetic';
    x.font=F(400,44);x.fillText('Packing list',M,120);
    if(pages.length>1){x.textAlign='right';x.fillText('Page '+(i+1)+' of '+pages.length,W-M,120);x.textAlign='left'}
    x.font=F(800,84);x.fillText(o.order_number||'',M,215,W-2*M);
    let y;
    if(i===0){
      x.font=F(400,46);x.fillText(o.customer||(o.address_lines||[])[0]||'',M,285,W-2*M);
      if(o.customer_ref){x.fillText('Ref '+o.customer_ref,M,345,W-2*M)}
      y=top0-60;
    }else y=top-60;
    x.font=F(700,34);x.fillText('QTY',M,y);x.fillText('CODE / DESCRIPTION',CX,y);
    x.fillRect(M,y+16,W-2*M,5);y+=21;
    for(const r of pg){
      let ry=y+24+50;
      x.font=F(800,72);x.fillText(r.q,M,ry+8,QW);
      x.font=F(800,50);for(const t of r.code){x.fillText(t,CX,ry,CW);ry+=58}
      x.font=F(400,42);for(const t of r.desc){x.fillText(t,CX,ry-8,CW);ry+=50}
      if(r.parts.length){ry+=10;x.font=F(400,38);for(const t of r.parts){x.fillText(t,CX+(t.startsWith('• ')?20:50),ry-8,CW-50);ry+=46}}
      y+=r.h;x.fillRect(M,y-3,W-2*M,3);
    }
    if(!rows.length){x.font=F(400,44);x.fillText('No items were read from the packing slip.',M,y+80,W-2*M)}
    if(i===pages.length-1){
      x.font=F(800,48);x.fillText(rows.length+' line'+(rows.length===1?'':'s')+' · '+(+total.toFixed(2))+' item'+(total===1?'':'s'),M,1640,W-2*M);
      if(o.notes){x.font=F(400,36);const n=wrap(x,'Note: '+o.notes,W-2*M);x.fillText(n[0]+(n.length>1?'…':''),M,1710,W-2*M)}
    }
    return cv;
  });
}

/* ---------- order details: product rows, notes, customer reference ---------- */
/* Text of a row under an item that has no line number, or '' when it is not part of the item
   (a barcode, the "Received" footer, a page total). */
function sub(items){
  const t=items.slice().sort((a,b)=>a.x-b.x).map(i=>i.s).join(' ').replace(/\s+/g,' ').trim()
    .replace(/^component\s*products?\s*:?\s*/i,'');
  if(!t||/^[\d\s]{6,}$/.test(t)||/^(received|page \d|total|sub-?total|packed by)/i.test(t))return '';
  // Unleashed prints a part as "45522 - Computer Science & AI Kit 7-9 (2.0000)": show it as "2 × 45522 Computer Science & AI Kit 7-9".
  const m=t.match(/^(\S+)\s+-\s+(.+?)\s*\((\d+(?:\.\d+)?)\)$/);
  return m?(+m[3])+' × '+m[1]+'  '+m[2]:t;
}
function details(items){
  const segs=segmentsOf(items.map(i=>({...i})));
  const out={rows:[],notes:'',ref:''};
  // Customer reference: value under "Reference Number" (current layout) or beside "Customer ref" (v2).
  const rh=segs.find(s=>/^reference number$/i.test(s.t));
  if(rh){const v=segs.filter(s=>s.y>rh.y+4&&s.y<rh.y+30&&s.x<rh.r+10&&s.r>rh.x-10).sort((a,b)=>a.y-b.y)[0];if(v)out.ref=v.t}
  const rb=segs.find(s=>/^customer ref(erence)?:?$/i.test(s.t));
  if(!out.ref&&rb){const v=segs.find(s=>Math.abs(s.y-rb.y)<4&&s.x>rb.r);if(v)out.ref=v.t}
  // Notes: text under a "NOTES" heading, or after "Comments:".
  const nh=segs.find(s=>/^notes?:?$/i.test(s.t));
  if(nh){const v=segs.filter(s=>s.y>nh.y+4&&s.y<nh.y+60&&Math.abs(s.x-nh.x)<20&&!/product|^#|^ln$/i.test(s.t)).sort((a,b)=>a.y-b.y);
    const t=[];let last=nh.y;for(const s of v){if(s.y-last>22)break;t.push(s.t);last=s.y}out.notes=t.join(' ')}
  const cm=segs.find(s=>/^comments?:$/i.test(s.t));
  if(!out.notes&&cm){const v=segs.find(s=>Math.abs(s.y-cm.y)<4&&s.x>cm.r);if(v)out.notes=v.t}
  // Product table: find the header row, then map each item below it to the nearest column on its left.
  const hdr=segs.find(s=>/(product|item)code/i.test(s.t.replace(/\s+/g,"")));
  if(!hdr)return out;
  // Build columns from the header words, so "Ln Product Code Product Description" splits even when the words sit close together.
  const hw=items.filter(i=>Math.abs(i.y-hdr.y)<4).sort((a,b)=>a.x-b.x).flatMap(i=>{const parts=i.s.trim().split(/\s+/);let x=i.x;const per=i.w/Math.max(1,i.s.length);return parts.map(p=>{const o={s:p,x};x+=(p.length+1)*per;return o})});
  const PAT=[['code',/^(product|item|stock)\s*code$/i],['desc',/^(product\s*|item\s*)?description$/i],['qty',/^(qty|quantity)(\s*ordered)?$/i],['ln',/^(ln|#|line)$/i]];
  const cols=[];
  for(let i=0;i<hw.length;){
    let hit=null;
    for(let n=3;n>=1&&!hit;n--){if(i+n>hw.length)continue;const t=hw.slice(i,i+n).map(w=>w.s).join(' ');for(const [k,re] of PAT)if(re.test(t)){hit={k,n};break}}
    cols.push({x:hw[i].x,k:hit?hit.k:'other'});i+=hit?hit.n:1;
  }
  const rowsY=[];
  for(const it of items.filter(i=>i.y>hdr.y+4).sort((a,b)=>a.y-b.y||a.x-b.x)){
    let r=rowsY.find(r=>Math.abs(r.y-it.y)<3);if(!r){r={y:it.y,items:[]};rowsY.push(r)}r.items.push(it)}
  let lastY=hdr.y;
  for(const r of rowsY){
    if(r.y-lastY>40)break;
    const c={};
    for(const it of r.items.sort((a,b)=>a.x-b.x)){
      let col=null;for(const k of cols)if(k.x<=it.x+6)col=k;
      if(!col)continue;c[col.k]=((c[col.k]||'')+' '+it.s).trim();
    }
    // A line number is short; a long run of digits on its own is a barcode under the table, not a line.
    if(!c.ln||!/^\d{1,4}$/.test(c.ln)||(!c.code&&!c.desc)){
      // A row with no line number right under an item belongs to it: the parts of an assembly
      // (Unleashed's "Component Products", printed on its own row) or a line note.
      const prev=out.rows[out.rows.length-1];
      const t=sub(r.items);
      if(prev&&t){(prev.parts||(prev.parts=[])).push(t);lastY=r.y;continue}
      if(out.rows.length)break;else continue}
    const q=parseFloat((c.qty||'').replace(/,/g,''));
    out.rows.push({ln:+c.ln,code:c.code||'',desc:(c.desc||'').replace(/\s+/g,' '),qty:isNaN(q)?null:q});
    lastY=r.y;
  }
  return out;
}

/* ---------- one PDF in, one entry per order out (an order can run over several pages) ---------- */
async function parseSlip(file){
  if(!window.pdfjsLib)throw new Error('The PDF reader did not load. Check your connection and reload.');
  const data=new Uint8Array(await file.arrayBuffer());
  const pdf=await pdfjsLib.getDocument({data:data.slice()}).promise;
  const orders=[];let prev=null;
  for(let p=1;p<=pdf.numPages;p++){
    const page=await pdf.getPage(p),vp=page.getViewport({scale:1}),tc=await page.getTextContent();
    const items=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:vp.height-i.transform[5],w:i.width}));
    if(!items.length){orders.push({pages:[p],error:'Page '+p+' has no readable text (is it a scan?).',lines:[],eircode:'',country:'Ireland',order:'',rows:[]});continue}
    const a=extract(items.map(i=>({...i})),p),d=details(items);
    const same=prev&&(a.order?a.order===prev.order:a.error);
    if(same){prev.pages.push(p);prev.rows.push(...d.rows);if(!prev.notes)prev.notes=d.notes;if(prev.error&&!a.error){Object.assign(prev,{lines:a.lines,eircode:a.eircode,country:a.country,error:null})}continue}
    prev={order:a.order,pages:[p],lines:a.lines||[],eircode:a.eircode||'',country:a.country||'Ireland',error:a.error||null,rows:d.rows,notes:d.notes,ref:d.ref};
    orders.push(prev);
  }
  return{orders,data};
}

/* Render chosen pages of a PDF to PNG data URLs (for printing the packing slip). */
async function renderPages(data,pages,scale){
  const pdf=await pdfjsLib.getDocument({data:data.slice?data.slice():data}).promise;
  const list=pages&&pages.length?pages:Array.from({length:pdf.numPages},(_,i)=>i+1);
  const out=[];
  for(const p of list){
    if(p<1||p>pdf.numPages)continue;
    const page=await pdf.getPage(p),vp=page.getViewport({scale:scale||2});
    const cv=document.createElement('canvas');cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
    const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
    await page.render({canvasContext:ctx,viewport:vp}).promise;
    out.push({src:cv.toDataURL('image/png'),w:vp.width,h:vp.height});
  }
  return out;
}

if(window.pdfjsLib&&window.pdfjsWorker)pdfjsLib.GlobalWorkerOptions.workerSrc='';
window.LabelCore={KEYS,COUNTIES,EIR,fmtEir,isIE,segmentsOf,extract,cleanup,details,check,LV,draw,packingList,parseSlip,renderPages,cfg,logo};
})();
