const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const canvas=$('#artboard');let ctx=canvas.getContext('2d');ctx.scale(2,2);
const CARD_THEME={
1:{border:'#73818a',top:'#273c48',bottom:'#172731'},
2:{border:'#528b65',top:'#244c38',bottom:'#153126'},
3:{border:'#467da5',top:'#234963',bottom:'#142c43'},
4:{border:'#a45d9f',top:'#69335f',bottom:'#3d203f'},
5:{border:'#c3a25e',top:'#826134',bottom:'#4b381f'},
6:{border:'#dbaa75',top:'#7e503a',bottom:'#41293c'},
7:{border:'#e1bd8a',top:'#775b76',bottom:'#354762'}};
const COST=Object.fromEntries(Object.entries(CARD_THEME).map(([cost,t])=>[cost,t.border]));
let priorityEditIndex=null;
let data,champMap,itemMap,traitMap,state,selected=-1,costFilter=0,lockFilter=false,selectedSummon=null,history=[],images=new Map(),drag=null,saveTimer,toastTimer;
const blank=()=>({version:1,title:'ZALVO COMP',titleCustom:false,difficultyCustom:false,subtitle:'',accent:'#f5fa23',difficulty:'none',background:'aurora',board:Array(28).fill(null),priority:[],traits:[],holders:[null,null],holderItems:[[],[]],summons:{},summonTypes:{},summonItems:{},idolCarry:null,traitMode:'auto'});
const image=p=>images.get(p);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2800)}
function snapshot(){history.push(JSON.stringify(state));if(history.length>50)history.shift()}
function syncTraits(){syncSummons();normalizeCarries();applyAutoTitle();applyAutoDifficulty();if(state.traitMode!=='manual')state.traits=CompModel.countTraits(state.board,champMap,traitMap,itemMap)}
function change(fn){snapshot();fn();syncTraits();save();render();renderSelection();renderPriority();renderTraits();renderDesign()}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{localStorage.setItem('tft-comp-studio-v1',JSON.stringify(state));$('#save-status').textContent='บันทึกในเครื่องแล้ว'}catch{toast('พื้นที่บันทึกในเครื่องเต็ม กรุณาบันทึกเป็นไฟล์')}},150)}
function champByName(name){return data.champions.find(x=>x.name===name)}
function itemByName(name){return data.items.find(x=>x.name.toLowerCase()===name.toLowerCase())}
function preset(){const s=blank();s.title='Ahri Choreographer';s.subtitle='';const positions={2:'Garen',3:'Leona',4:'Swain',5:'Galio',6:"K’Sante",14:'Smeech',15:'Viego',22:'Ahri',24:'Mel'};for(const [p,n]of Object.entries(positions)){let c=champByName(n)||champByName(n.replace('’',"'"));if(c)s.board[p]={id:c.id,stars:1,items:[],carry:['Ahri','Garen','Mel'].includes(n),holder:false}}const builds={Ahri:['Hextech Gunblade','Jeweled Gauntlet','Blue Buff'],Garen:['Gargoyle Stoneplate',"Dragon's Claw",'Warmog\'s Armor'],Mel:['Archangel\'s Staff','Spear of Shojin','Rabadon\'s Deathcap']};for(const u of s.board.filter(Boolean)){const ns=builds[champMap[u.id].name]||[];u.items=ns.map(itemByName).filter(Boolean).map(x=>x.id)}s.priority=['B.F. Sword','Tear of the Goddess','Needlessly Large Rod','Recurve Bow'].map(itemByName).filter(Boolean).map(x=>x.id);s.traits=[['Synthwave',1,'1'],['Choreographer',3,'2 3 4 5'],['Arcanist',2,'2 4 6'],['Bodyguard',2,'2 4 6'],['Frontman',2,'2 4 6'],['Jazz',2,'2 3 4'],['Slayer',2,'2 4 6'],['Heartsteel',1,'1 3 5 7'],['R&B',1,'1 2']].map(([name,count,breaks])=>({id:data.traits.find(t=>t.name===name)?.id,count,breaks})).filter(x=>x.id);return s}
function hexPath(x,y,w=92,h=106){ctx.beginPath();ctx.moveTo(x,y-h/2);ctx.lineTo(x+w/2,y-h/4);ctx.lineTo(x+w/2,y+h/4);ctx.lineTo(x,y+h/2);ctx.lineTo(x-w/2,y+h/4);ctx.lineTo(x-w/2,y-h/4);ctx.closePath()}
function cellPos(i){return CompModel.boardCellPosition(i)}
function fitText(text,x,y,max,size=22,color='#fff',align='left',weight=700){ctx.fillStyle=color;ctx.textAlign=align;let s=size;ctx.font=`${weight} ${s}px "Noto Sans Thai", sans-serif`;while(ctx.measureText(text).width>max&&s>9){s-=.5;ctx.font=`${weight} ${s}px "Noto Sans Thai", sans-serif`}ctx.fillText(text,x,y);ctx.textAlign='left'}
function cover(img,x,y,w,h){if(!img?.complete||!img.naturalWidth)return;let scale=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/scale,sh=h/scale;ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h)}
function squareItem(id,x,y,size=35){let item=itemMap[id];if(!item)return;ctx.fillStyle='#131824';ctx.fillRect(x-1,y-1,size+2,size+2);cover(image(item.image),x,y,size,size)}
function drawStars(count,x,y,r=10){
  if(count<=1)return;
  ctx.save();ctx.lineJoin='round';ctx.lineWidth=2;ctx.strokeStyle='#493114';
  ctx.shadowColor='#000';ctx.shadowBlur=3;ctx.shadowOffsetY=1;
  const gold=ctx.createLinearGradient(0,y-r,0,y+r);gold.addColorStop(0,'#fff6b0');gold.addColorStop(.45,'#ffe36a');gold.addColorStop(1,'#e6a630');ctx.fillStyle=gold;
  for(let n=0;n<count;n++){
    const cx=x+(n-(count-1)/2)*r*1.85;ctx.beginPath();
    for(let p=0;p<10;p++){const a=-Math.PI/2+p*Math.PI/5,rr=p%2?r*.46:r;const px=cx+Math.cos(a)*rr,py=y+Math.sin(a)*rr;if(p===0)ctx.moveTo(px,py);else ctx.lineTo(px,py)}
    ctx.closePath();ctx.stroke();ctx.fill();
  }
  ctx.restore();
}
function drawUnit(u,i,editing){const c=champMap[u.id],{x,y}=cellPos(i);if(!c)return;ctx.save();hexPath(x,y);ctx.clip();cover(image(c.icon||c.image),x-50,y-53,100,106);const g=ctx.createLinearGradient(0,y,0,y+55);g.addColorStop(0,'#0000');g.addColorStop(1,'#000e');ctx.fillStyle=g;ctx.fillRect(x-50,y,100,55);ctx.restore();hexPath(x,y);ctx.strokeStyle=COST[c.cost]||'#fff';ctx.lineWidth=3;ctx.stroke();fitText(c.name,x,y+27,85,16,'#fff','center');drawStars(u.stars,x,y-41,10);}
function drawShopCard(c,u,x,y,w=254,h=185){
  const theme=c.summon?{border:'#e0596a',top:'#5a2442',bottom:'#2f1226'}:CARD_THEME[c.cost]||CARD_THEME[7],plate=34,artH=h-plate;
  ctx.fillStyle='#0009';ctx.fillRect(x+5,y+6,w,h);
  cover(image(c.image),x,y,w,artH);
  const shade=ctx.createLinearGradient(x,y,x+w*.85,y);shade.addColorStop(0,'#03070dda');shade.addColorStop(.55,'#04070c69');shade.addColorStop(1,'#0000');ctx.fillStyle=shade;ctx.fillRect(x,y,w,artH);
  const bottom=ctx.createLinearGradient(0,y+artH*.5,0,y+artH);bottom.addColorStop(0,'#0000');bottom.addColorStop(1,'#03070b72');ctx.fillStyle=bottom;ctx.fillRect(x,y+artH*.5,w,artH*.5);
  const fadeStart=y+artH-76,fill=ctx.createLinearGradient(0,fadeStart,0,y+h);fill.addColorStop(0,theme.top+'00');fill.addColorStop(.44,theme.top+'55');fill.addColorStop(76/(76+plate),theme.top);fill.addColorStop(1,theme.bottom);ctx.fillStyle=fill;ctx.fillRect(x,fadeStart,w,h-(fadeStart-y));
  const ts=(c.traits||[]).map(id=>traitMap[id]).filter(Boolean),line=24,start=y+artH-12-(ts.length-1)*line;
  ts.forEach((t,j)=>{const ty=start+j*line;ctx.save();ctx.shadowColor='#000';ctx.shadowBlur=4;cover(image(t.image),x+11,ty-17,17,17);fitText(t.name,x+36,ty-2,w-49,19,'#e7dfcb','left',600);ctx.restore()});
  drawStars(u.stars,x+19+(u.stars-1)*8.325,y+17,9);
  fitText(c.name,x+10,y+h-8,w-58,22,'#e0d4ad','left',700);
  if(!c.summon){ctx.fillStyle='#cdb67f';ctx.beginPath();ctx.ellipse(x+w-33,y+h-14,4.3,5.4,.48,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#f2dfac';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+w-34,y+h-17);ctx.lineTo(x+w-31,y+h-13);ctx.stroke();
  fitText(String(c.cost),x+w-10,y+h-8,17,20,'#e6dab8','right',700)}
  ctx.strokeStyle=theme.border;ctx.lineWidth=1.5;ctx.strokeRect(x,y,w,h);
  ctx.strokeStyle='#c5bf9b80';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+2,y+15);ctx.lineTo(x+2,y+2);ctx.lineTo(x+15,y+2);ctx.moveTo(x+w-15,y+h-2);ctx.lineTo(x+w-2,y+h-2);ctx.lineTo(x+w-2,y+h-15);ctx.stroke();
}
function render(editing=true){if(!data||!state)return;ctx.clearRect(0,0,1080,1050);ctx.fillStyle='#0b0e12';ctx.fillRect(0,0,1080,1050);if(state.background!=='dark'){
  const left=ctx.createRadialGradient(-100,1000,0,-100,1000,1100);left.addColorStop(0,state.background==='violet'?'#45257bd9':'#00618ad9');left.addColorStop(.5,state.background==='violet'?'#36206588':'#00456588');left.addColorStop(1,'#00000000');ctx.fillStyle=left;ctx.fillRect(0,0,1080,1050);
  const right=ctx.createRadialGradient(1100,770,0,1100,770,850);right.addColorStop(0,'#5f1855aa');right.addColorStop(.55,'#42144066');right.addColorStop(1,'#42144000');ctx.fillStyle=right;ctx.fillRect(0,0,1080,1050);
}ctx.fillStyle=CompModel.DIFFICULTY[state.difficulty||'none'].color;ctx.fillRect(60,31,960,72);fitText((state.title||'ZALVO COMP')+(CompModel.DIFFICULTY[state.difficulty||'none'].label?' ('+CompModel.DIFFICULTY[state.difficulty||'none'].label+')':''),540,81,925,43,'#080a0c','center',900);if(state.subtitle)fitText(state.subtitle,540,125,995,17,'#c3c7d1','center',500);
ctx.fillStyle='#212629';ctx.fillRect(25,143,816,399);ctx.fillStyle='#1a1e24';ctx.fillRect(858,143,197,399);
for(let i=0;i<28;i++){const{x,y}=cellPos(i);hexPath(x,y);ctx.fillStyle='#1e2226';ctx.fill();ctx.strokeStyle='#101418';ctx.lineWidth=1.5;ctx.stroke();if(state.board[i]){ctx.save();if(editing&&drag?.moved&&drag.source==='board'&&drag.i===i)ctx.globalAlpha=.3;drawUnit(state.board[i],i,editing);ctx.restore()}else{const k=summonAt(i);if(k){ctx.save();if(editing&&drag?.moved&&drag.source==='summon'&&drag.key===k)ctx.globalAlpha=.3;drawSummon(k,i,editing);ctx.restore()}}}
// Draw every unit first, then all equipped items above every hex/portrait.
for(let i=0;i<28;i++){const u=state.board[i];if(!u)continue;const{x,y}=cellPos(i);ctx.save();if(editing&&drag?.moved&&drag.source==='board'&&drag.i===i)ctx.globalAlpha=.3;u.items.forEach((id,j)=>squareItem(id,x-u.items.length*11+j*22,y+37,21));ctx.restore()}
for(const[k,i]of Object.entries(state.summons||{})){const list=state.summonItems?.[k]||[],{x,y}=cellPos(i);list.forEach((id,j)=>squareItem(id,x-list.length*11+j*22,y+37,21))}

const traits=state.traits.filter(t=>CompModel.traitTier(t.count,traitMap[t.id])>0).slice(0,14),row=Math.min(36,360/Math.max(traits.length,1));traits.forEach((t,i)=>{const tr=traitMap[t.id];if(!tr)return;const y=166+i*row;const levels=String(t.breaks).split(/[ ,/]+/).map(Number).filter(n=>n>0),active=levels.filter(n=>t.count>=n).length;const tier=CompModel.traitTier(t.count,tr);let fill=['#454b55','#a87950','#aeb9c8','#d4ae59'][tier];if(tier===4){fill=ctx.createLinearGradient(869,y-14,896,y+16);[['#b7fff5',0],['#a9c6ff',.3],['#efc2ff',.6],['#fff6b8',.8],['#b6f4e2',1]].forEach(([c,o])=>fill.addColorStop(o,c))}ctx.fillStyle=fill;hexPath(882,y+1,27,31);ctx.fill();cover(image(tr.image),871,y-10,22,22);fitText(String(t.count),910,y+7,25,17);fitText(tr.name,932,y+1,112,13);fitText(levels.join(' › '),932,y+15,112,10,'#b3b7c1','left',500)});if(!traits.length){fitText('ยังไม่มี Trait',956,333,160,18,'#8b929e','center')}
ctx.fillStyle='#090c17ba';ctx.fillRect(25,565,1030,97);fitText('ชิ้นส่วนสำคัญ',40,622,220,30);state.priority.slice(0,6).forEach((id,i)=>squareItem(id,250+i*53,592,42));drawHolders(editing);
const cards=carryCards(),anyCard=cards.some(Boolean),boardDrag=!!(editing&&drag?.moved&&(drag.source==='board'||drag.key==='idol'));
if(!anyCard){fitText('เลือกตัวหลักเพื่อแสดงการ์ดและไอเทม',540,790,900,25,'#909aaa','center',500)}
cards.forEach((card,i)=>{const cx=190+i*350,x=cx-127,y=677;
  if(card){const u=card.u,c=cardChamp(card);drawShopCard(c,u,x,y);u.items.forEach((id,j)=>squareItem(id,x+18+j*78,877,61));(u.alternatives||[]).forEach((id,j)=>squareItem(id,x+18+j*78,954,61));if(!u.items.length)fitText('ยังไม่ได้ใส่ไอเทม',cx,923,230,16,'#8995a5','center',500)}
  else if(editing&&anyCard){ctx.save();ctx.setLineDash([8,6]);ctx.strokeStyle='#4a5468';ctx.lineWidth=2;ctx.strokeRect(x,y,254,185);ctx.restore();fitText('ลากตัวละครมาวางที่นี่',cx,780,230,16,'#6b7689','center',500)}
  if(boardDrag){ctx.save();ctx.setLineDash([10,6]);ctx.strokeStyle='#e8fa71';ctx.lineWidth=3;ctx.strokeRect(x-3,y-3,260,191);ctx.restore()}
});
}
function renderSelection(){if(selectedSummon&&state.summons?.[selectedSummon]!==undefined)return renderSummonSelection();const u=state.board[selected],c=u&&champMap[u.id];$('#selection').innerHTML=c?`<div class="selected-head"><img src="${esc(c.icon||c.image)}" alt=""><div><strong>${esc(c.name)}</strong><div class="muted">ช่อง ${selected+1} · ราคา ${c.cost}</div></div></div><div class="selection-actions"><span class="star-selector" role="group" aria-label="ระดับดาว">${[1,2,3].map(n=>`<button data-stars="${n}" aria-label="${n} ดาว" aria-pressed="${u.stars===n}" class="${u.stars===n?'active':''}">${n} ★</button>`).join('')}</span><button id="carry" class="${u.carry?'active':''}">ตัวหลัก</button><button id="remove-unit">ลบ</button></div>`:`<strong>เลือกแชมเปี้ยนเพื่อเริ่มจัดทีม</strong><p class="helper">คลิกในรายการเพื่อเพิ่มลงช่องว่างแรก · คลิกตัวบนบอร์ดเพื่อแก้ดาวและไอเทม</p>`;
if(c){$$('[data-stars]').forEach(b=>b.onclick=()=>change(()=>u.stars=+b.dataset.stars));$('#carry').onclick=()=>{const wasCarry=u.carry;change(()=>{materializeCarries();if(wasCarry){u.carry=false;u.carrySlot=null;return}if(u.carry)return;const free=freeCarrySlot();if(free===undefined){toast('แสดงตัวหลักได้สูงสุด 3 ตัว');return}u.carry=true;u.carrySlot=free})};$('#remove-unit').onclick=()=>change(()=>state.board[selected]=null);$$('[data-remove-item]').forEach(b=>b.onclick=()=>change(()=>u.items.splice(+b.dataset.removeItem,1)))}
$('#mobile-board').innerHTML=state.board.map((u,i)=>u?`<button data-cell="${i}" aria-label="แก้ไข ${esc(champMap[u.id].name)} ช่อง ${i+1}">${esc(champMap[u.id].name)}</button>`:'').join('');$$('[data-cell]').forEach(b=>b.onclick=()=>selectCell(+b.dataset.cell))}
function selectCell(i){if(!state.board[i])return;selectedSummon=null;selected=i;selectedHolder=null;renderSelection();renderItemSlots()}
function searchText(value){return String(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')}
function matchesChampionSearch(champion,query){
  const words=query.trim().split(/\s+/).map(searchText).filter(Boolean);
  const fields=[champion.name,...(champion.traits||[]).map(id=>traitMap[id]?.name||'')].map(searchText);
  return words.every(word=>fields.some(field=>field.includes(word)));
}
function renderChamps(){const q=$('#champ-search').value;$('#champ-library').innerHTML=data.champions.filter(c=>(!costFilter||c.cost===costFilter)&&(!lockFilter||(window.UNLOCKS&&window.UNLOCKS[c.id]))&&matchesChampionSearch(c,q)).sort((a,b)=>a.cost-b.cost||a.name.localeCompare(b.name)).map(c=>{const t=CARD_THEME[c.cost]||CARD_THEME[7];return `<button class="champ" draggable="false" data-champ="${c.id}" style="--cost:${t.border};--plate-a:${t.top};--plate-b:${t.bottom}" title="เพิ่ม ${esc(c.name)} ลงช่องว่างแรก หรือลากไปวางบนบอร์ด"><span class="champ-art"><img class="champ-portrait" loading="lazy" src="${esc(c.image)}" alt="${esc(c.name)}"><span class="champ-traits">${(c.traits||[]).map(id=>traitMap[id]).filter(Boolean).map(tr=>`<span><img src="${esc(tr.image)}" alt=""><span>${esc(tr.name)}</span></span>`).join('')}</span>${lockBadge(c)}</span><span class="champ-label"><span>${esc(c.name)}</span><small><i class="gold-coin" aria-hidden="true"></i>${c.cost}</small></span></button>`}).join('')||'<p class="empty-search">ไม่พบแชมเปี้ยนหรือ Trait ที่ตรงกัน ลองเปลี่ยนคำค้นหาหรือตัวกรองราคา</p>';$$('[data-champ]').forEach(b=>{b.onclick=e=>{if(suppressLibraryClick){e.preventDefault();return}libraryPick(b.dataset.champ)};b.onpointerdown=e=>{if(e.button!==0)return;beginDrag(e,{source:'library',id:b.dataset.champ,i:null},b)};b.ondragstart=e=>e.preventDefault();b.querySelectorAll('img').forEach(im=>im.draggable=false)})}
function appendChamp(id){const i=CompModel.firstEmptySlot(state.board.map((u,k)=>u||summonAt(k)||null));if(i<0){toast('บอร์ดเต็มแล้ว ลบตัวก่อนเพิ่ม');return}addChamp(id,i)}
function addChamp(id,i){if(!champMap[id]||i<0||i>=28)return;selectedSummon=null;change(()=>{state.board[i]=CompModel.replaceUnit(state.board[i],id);selected=i});toast(`${champMap[id].name} · ${state.board[i].stars} ดาว`)}
const categoryLabels={completed:'ไอเท็มเต็ม',component:'ส่วนประกอบ',artifact:'Artifact',radiant:'Radiant',emblem:'Emblem',special:'พิเศษ'};
const itemFilters={unit:'completed',alternative:'completed'};
function itemButton(i,mode){return `<button data-item="${esc(i.id)}" data-mode="${mode}" title="${esc(i.name)}"><img src="${esc(i.image)}" alt="${esc(i.name)}" loading="lazy"></button>`}
function renderItems(){
  for(const mode of ['unit','alternative']){
    const q=searchText($('#'+mode+'-search').value),kind=itemFilters[mode];
    $('#'+mode+'-categories').innerHTML=Object.entries(categoryLabels).map(([key,label])=>`<button data-item-kind="${key}" data-mode="${mode}" class="${kind===key?'active':''}">${label}</button>`).join('');
    // Searching looks in every category and also matches the trait an item grants (e.g. 'kda' finds K/DA Emblem).
    const items=data.items.filter(i=>(q||i.category===kind)&&(searchText(i.name).includes(q)||searchText(traitMap[i.traitId]?.name||'').includes(q)));
    const groups=[...new Set(items.map(i=>i.role||'อื่น ๆ'))];
    $('#'+mode+'-library').innerHTML=groups.map(group=>`<section class="item-group"><h3>${esc(group)}</h3><div class="item-library">${items.filter(i=>(i.role||'อื่น ๆ')===group).map(i=>itemButton(i,mode)).join('')}</div></section>`).join('')||'<p class="helper">ไม่พบไอเทม</p>';
  }
  $$('[data-item-kind]').forEach(b=>b.onclick=()=>{itemFilters[b.dataset.mode]=b.dataset.itemKind;renderItems()});
  $$('[data-item]').forEach(b=>b.onclick=()=>equipItem(b.dataset.item,b.dataset.mode));
  renderItemSlots();
}
// Items go to the selected holder (when one is selected) or to the selected board unit.
function itemOwner(){
  if(selectedHolder!==null&&state.holders[selectedHolder])return{holder:true,name:champMap[state.holders[selectedHolder]].name+' · ตัวถือของ',lists:{items:state.holderItems[selectedHolder]}};
  if(selectedSummon&&state.summons?.[selectedSummon]!==undefined)return{holder:false,summon:selectedSummon,name:summonInfo(selectedSummon).name,lists:{items:summonItems(selectedSummon)}};
  const u=state.board[selected];return u?{holder:false,name:champMap[u.id].name,lists:{items:u.items,alternatives:u.alternatives||[]}}:null}
function equipItem(id,mode){
  const o=itemOwner();if(!o)return toast('เลือกแชมเปี้ยนบนบอร์ดหรือช่องตัวถือของก่อน');
  if(o.holder){if(mode==='alternative')return toast('ตัวถือของไม่มีไอเทมทางเลือก');const k=selectedHolder;if(state.holderItems[k].length>=3)return toast('ครบ 3 ชิ้นแล้ว คลิกไอเทมที่ใส่เพื่อลบ');change(()=>state.holderItems[k].push(id));return}
  if(o.summon){if(mode==='alternative')return toast(`${o.name} ไม่มีไอเทมทางเลือก`);if(o.lists.items.length>=3)return toast('ครบ 3 ชิ้นแล้ว คลิกไอเทมที่ใส่เพื่อลบ');const k=o.summon;change(()=>summonItems(k).push(id));return}
  const u=state.board[selected],key=mode==='alternative'?'alternatives':'items';
  if((u[key]||[]).length>=3)return toast('ครบ 3 ชิ้นแล้ว คลิกไอเทมที่ใส่เพื่อลบ');
  change(()=>{u[key]||=[];u[key].push(id)});
}
function renderItemSlots(){
  const owner=state?itemOwner():null;
  $$('.item-unit-name').forEach(el=>el.textContent=owner?owner.name:'เลือกตัวบนบอร์ดหรือตัวถือของ');
  for(const mode of ['unit','alternative']){
    const key=mode==='unit'?'items':'alternatives',items=owner?.lists[key]||[];
    $('#'+mode+'-slots').innerHTML=Array.from({length:3},(_,i)=>items[i]?`<button data-slot-mode="${mode}" data-slot="${i}" title="ลบ ${esc(itemMap[items[i]].name)}"><img src="${esc(itemMap[items[i]].image)}" alt="${esc(itemMap[items[i]].name)}"><span>×</span></button>`:'<span class="empty-item-slot"></span>').join('');
  }
  // Left click or right click on an equipped item takes it off the unit.
  $$('[data-slot]').forEach(b=>{const takeOff=()=>{const list=itemOwner()?.lists[b.dataset.slotMode==='unit'?'items':'alternatives'];if(list)change(()=>{list.splice(+b.dataset.slot,1)})};b.onclick=takeOff;b.oncontextmenu=e=>{e.preventDefault();takeOff()}});
}

function renderDesign(){
  $('#title-hit').setAttribute('aria-label','เปลี่ยนชื่อคอมพ์: '+state.title);
  renderTitleAuto();
  $$('[data-difficulty]').forEach(b=>{const active=b.dataset.difficulty===state.difficulty;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
  renderItemSlots();
}
function renderTraits(){} 

function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*1080/r.width,y:(e.clientY-r.top)*1050/r.height}}
function hit(e){const p=point(e);return CompModel.boardCellAt(p.x,p.y)}
function validate(s){if(!s||s.version!==1||!Array.isArray(s.board)||s.board.length!==28)throw Error('ไฟล์ไม่ใช่คอมพ์ที่รองรับ');let out=blank();out.traitMode=s.traitMode==='manual'?'manual':'auto';const title=CompModel.parseTitle(s.title,s.difficulty);out.title=title.title;out.titleCustom=typeof s.titleCustom==='boolean'?s.titleCustom:title.title!=='ZALVO COMP';out.difficulty=title.difficulty;out.difficultyCustom=typeof s.difficultyCustom==='boolean'?s.difficultyCustom:['easy','medium','hard'].includes(title.difficulty);out.subtitle=String(s.subtitle||'').slice(0,120);out.accent=/^#[0-9a-f]{6}$/i.test(s.accent)?s.accent:out.accent;out.background=['aurora','dark','violet'].includes(s.background)?s.background:'aurora';out.board=s.board.map(u=>u&&champMap[u.id]?{id:u.id,stars:[1,2,3].includes(u.stars)?u.stars:2,items:(Array.isArray(u.items)?u.items:[]).filter(id=>itemMap[id]).slice(0,3),alternatives:(Array.isArray(u.alternatives)?u.alternatives:[]).filter(id=>itemMap[id]).slice(0,3),carry:!!u.carry,carrySlot:Number.isInteger(u.carrySlot)&&u.carrySlot>=0&&u.carrySlot<3?u.carrySlot:null,holder:!!u.holder}:null);out.priority=(Array.isArray(s.priority)?s.priority:[]).filter(id=>itemMap[id]).slice(0,6);out.traits=(Array.isArray(s.traits)?s.traits:[]).filter(t=>traitMap[t.id]).slice(0,11).map(t=>({id:t.id,count:Math.min(99,Math.max(0,Number(t.count)||0)),breaks:String(t.breaks||'').slice(0,40)}));out.holders=[0,1].map(k=>{const id=Array.isArray(s.holders)?s.holders[k]:null;return champMap[id]?id:null});if(!Array.isArray(s.holders)){out.board.filter(u=>u?.holder).slice(0,2).forEach((u,k)=>{out.holders[k]=u.id})}out.holderItems=[0,1].map(k=>(Array.isArray(s.holderItems?.[k])?s.holderItems[k]:[]).filter(id=>itemMap[id]).slice(0,3));for(const[k,def]of Object.entries(CompModel.SUMMONS)){const i=s.summons?.[k],t=s.summonTypes?.[k];if(Number.isInteger(i)&&i>=0&&i<28)out.summons[k]=i;if(def.types.includes(t))out.summonTypes[k]=t}out.summonItems={idol:(Array.isArray(s.summonItems?.idol)?s.summonItems.idol:[]).filter(id=>itemMap[id]).slice(0,3)};out.idolCarry=[0,1,2].includes(s.idolCarry)?s.idolCarry:null;return out}
function downloadBlob(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function exportPNG(){const b=$('#export');b.disabled=true;b.textContent='กำลังสร้างภาพ…';try{await document.fonts.ready;const paths=new Set([...state.board.filter(Boolean).flatMap(u=>[champMap[u.id].image,champMap[u.id].icon,...[...u.items,...(u.alternatives||[])].map(i=>itemMap[i].image)]),...state.priority.map(i=>itemMap[i].image),...(state.holders||[]).filter(Boolean).map(id=>champMap[id].image),...(state.holderItems||[]).flat().filter(id=>itemMap[id]).map(id=>itemMap[id].image),...state.traits.map(t=>traitMap[t.id].image),...Object.keys(state.summons||{}).flatMap(k=>[summonInfo(k).image,summonInfo(k).splash]),...Object.values(state.summonItems||{}).flat().filter(id=>itemMap[id]).map(id=>itemMap[id].image)].filter(Boolean));await Promise.all([...paths].map(loadImage));render(false);const blob=await new Promise(r=>exportCanvas().toBlob(r,'image/png'));if(!blob)throw Error('สร้างไฟล์ไม่ได้');downloadBlob(blob,(state.title||'TFT-comp').replace(/[<>:"/\\|?*]/g,'-')+'.png');toast('ดาวน์โหลดภาพ PNG 2160 × 2100 แล้ว')}catch(e){toast('ส่งออกไม่สำเร็จ: '+e.message)}finally{render();b.disabled=false;b.textContent='ดาวน์โหลด PNG'}}
// Hundreds of images finish loading at start-up; redraw the big canvas once per frame, not once per image.
let renderQueued=false;function scheduleRender(){if(renderQueued)return;renderQueued=true;requestAnimationFrame(()=>{renderQueued=false;render()})}
const pending=new Map();function loadImage(path){if(pending.has(path))return pending.get(path);const p=new Promise((resolve,reject)=>{const im=new Image();images.set(path,im);im.onload=()=>{scheduleRender();resolve(im)};im.onerror=()=>reject(Error('โหลดภาพไม่สำเร็จ กรุณาลองใหม่'));im.src=path});pending.set(path,p);p.catch(()=>{pending.delete(path)});return p}
async function init(){try{data=await(await fetch('data.json?v=18')).json();champMap=Object.fromEntries(data.champions.map(c=>[c.id,c]));itemMap=Object.fromEntries(data.items.map(i=>[i.id,i]));traitMap=Object.fromEntries(data.traits.map(t=>[t.id,t]));try{const saved=localStorage.getItem('tft-comp-studio-v1');state=saved?validate(JSON.parse(saved)):blank()}catch{state=blank()}$('#cost-filters').innerHTML=[0,...new Set(data.champions.map(c=>c.cost).sort((a,b)=>a-b))].map(c=>`<button data-cost="${c}" class="${!c?'active':''}">${c||'ทุก'}</button>`).join('');$$('[data-cost]').forEach(b=>b.onclick=()=>{costFilter=+b.dataset.cost;$$('[data-cost]').forEach(x=>x.classList.toggle('active',x===b));renderChamps()});setupLockFilter();syncTraits();renderChamps();renderItems();renderDesign();renderSelection();renderPriority();render();const paths=[...new Set([...data.champions.flatMap(c=>[c.image,c.icon]),...data.items.map(i=>i.image),...data.traits.map(t=>t.image),...Object.values(SUMMON_INFO).flatMap(s=>[s.image,s.splash])].filter(Boolean))];let done=0,failed=0;await Promise.all(paths.map(p=>loadImage(p).catch(()=>failed++).finally(()=>{$('#asset-status').textContent=`ภาพ ${++done}/${paths.length}`})));$('#asset-status').textContent=failed?`โหลดภาพไม่ได้ ${failed} ภาพ`:'ภาพเกมพร้อมใช้งาน';document.fonts.ready.then(()=>render())}catch(e){$('#asset-status').textContent='โหลดข้อมูลไม่ได้';toast(e.message)}}
$('#champ-search').oninput=renderChamps;
for(const mode of ['unit','alternative'])$('#'+mode+'-search').oninput=renderItems;
$$('[data-difficulty]').forEach(b=>b.onclick=()=>{change(()=>{if(state.difficultyCustom&&state.difficulty===b.dataset.difficulty)state.difficultyCustom=false;else{state.difficulty=b.dataset.difficulty;state.difficultyCustom=true}});renderDesign()});
function editTitle(){const input=$('#title-input');input.value=state.title;input.hidden=false;$('#title-hit').hidden=true;input.focus();input.select()}
function closeTitle(commit){const input=$('#title-input');if(input.hidden)return;const title=input.value.trim()||'ZALVO COMP';input.hidden=true;$('#title-hit').hidden=false;if(commit&&title!==state.title){change(()=>{state.title=title;state.titleCustom=title!=='ZALVO COMP'});renderDesign()}}
// Switch between the automatic comp name and a name kept as typed; turning it back on renames at once (undo restores the typed name).
function renderTitleAuto(){const on=!state.titleCustom,b=$('#title-auto');b.setAttribute('aria-pressed',String(on));b.title=on?'ชื่อคอมพ์เปลี่ยนตามบอร์ด · กดเพื่อล็อคชื่อปัจจุบัน':'ชื่อคอมพ์ถูกล็อคไว้ · กดเพื่อกลับเป็นชื่ออัตโนมัติ'}
$('#title-auto').onclick=()=>{const auto=!!state.titleCustom;change(()=>{state.titleCustom=!auto});toast(auto?'กลับเป็นชื่ออัตโนมัติแล้ว':'ล็อคชื่อปัจจุบันไว้แล้ว')};
// ---- Team Code import: replaces the board with the champions in a TFT team planner code (undo brings the old board back). ----
function importTeamCode(text){const code=data&&CompModel.parseTeamCode(text,data.champions);
  if(!code){toast('ไม่พบ Team Code ในข้อความที่วาง');return false}
  if(code.set!=='19'){toast(`โค้ดนี้เป็นของ Set ${code.set} ตอนนี้รองรับเฉพาะ Set 19`);return false}
  if(!code.ids.length){toast('โค้ดนี้ไม่มีตัวละครที่รู้จัก');return false}
  selected=-1;selectedHolder=null;holderTarget=null;selectedSummon=null;updateHolderHint();
  change(()=>{state=Object.assign(blank(),{subtitle:state.subtitle,accent:state.accent,background:state.background,board:CompModel.placeTeam(code.ids,data.champions)})});
  closeTeamCode();toast(`ใส่ ${code.ids.length} ตัวจาก Team Code แล้ว`+(code.unknown?` · ไม่รู้จัก ${code.unknown} ตัว`:''));return true}
function closeTeamCode(){$('#team-code-panel').hidden=true;$('#team-code').setAttribute('aria-expanded','false');$('#team-code-input').value=''}
$('#team-code').onclick=()=>{if(!$('#team-code-panel').hidden)return closeTeamCode();$('#team-code-panel').hidden=false;$('#team-code').setAttribute('aria-expanded','true');$('#team-code-input').focus()};
$('#team-code-form').onsubmit=e=>{e.preventDefault();importTeamCode($('#team-code-input').value)};
$('#team-code-input').onkeydown=e=>{if(e.key==='Escape'){closeTeamCode();$('#team-code').focus()}};
document.addEventListener('pointerdown',e=>{if(!$('#team-code-panel').hidden&&!e.target.closest('#team-code-panel,#team-code'))closeTeamCode()});
// Ctrl+V anywhere on the page works too.
document.addEventListener('paste',e=>{const text=e.clipboardData?.getData('text')||'';if(!data||!CompModel.parseTeamCode(text,data.champions))return;e.preventDefault();if(!$('#title-input').hidden)closeTitle(false);importTeamCode(text)});
$('#title-hit').onclick=editTitle;$('#title-input').onblur=()=>closeTitle(true);$('#title-input').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();closeTitle(true)}if(e.key==='Escape'){e.preventDefault();closeTitle(false)}};
let suppressLibraryClick=false;
const dragPreview=document.createElement('div');dragPreview.id='unit-drag-preview';dragPreview.className='unit-drag-preview';dragPreview.hidden=true;dragPreview.setAttribute('aria-hidden','true');document.body.append(dragPreview);
function beginDrag(e,source,target){
  if(drag)cancelDrag();drag={...source,x:e.clientX,y:e.clientY,pointerId:e.pointerId,moved:false,target};
  const c=source.source==='summon'?summonInfo(source.key):champMap[source.id];if(!c){drag=null;return}
  const size=source.source==='board'?Math.max(55,Math.min(100,canvas.getBoundingClientRect().width/1080*100)):80;
  dragPreview.style.width=size+'px';dragPreview.style.setProperty('--unit-border',c.color||COST[c.cost]||'#aaa');
  dragPreview.innerHTML=`<div class="drag-hex"><img src="${esc(c.icon||c.image)}" alt=""><span>${esc(c.name)}</span></div>`;
  target.setPointerCapture(e.pointerId);
}
function moveDrag(e){
  if(!drag||e.pointerId!==drag.pointerId)return;
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>=5){drag.moved=true;dragPreview.hidden=false;document.body.classList.add('dragging-unit');render()}
  if(drag.moved){e.preventDefault();dragPreview.style.left=e.clientX+'px';dragPreview.style.top=e.clientY+'px';}
}
function cancelDrag(){const d=drag;drag=null;dragPreview.hidden=true;document.body.classList.remove('dragging-unit');if(d?.target.hasPointerCapture(d.pointerId))d.target.releasePointerCapture(d.pointerId);render()}
function endDrag(e){
  if(!drag||e.pointerId!==drag.pointerId)return;const d=drag,to=hit(e);cancelDrag();
  if(d.source==='summon'){if(!d.moved){if(to===d.i){if(d.key==='idol')selectSummon(d.key);else summonHint(d.key)}}else if(to>=0&&to!==d.i)moveBoard(d.i,to);else if(to<0&&d.key==='idol'){const q=point(e),col=Math.round((q.x-190)/350);if(q.y>=660&&q.y<=1030&&col>=0&&col<3)assignCarry('idol',col)}return}
  if(!d.moved)return;
  const p=point(e),hs=holderSlotAt(p);
  if(d.source==='library'){suppressLibraryClick=true;setTimeout(()=>suppressLibraryClick=false,0);if(hs>=0){setHolder(hs,d.id);return}if(to>=0)addChamp(d.id,to);return}
  if(d.source==='board'&&to<0){if(hs>=0&&state.board[d.i]){setHolder(hs,state.board[d.i].id);return}if(p.y>=660&&p.y<=1030&&state.board[d.i]){const col=Math.round((p.x-190)/350);if(col>=0&&col<3){assignCarry(d.i,col);return}}}
  if(to>=0&&to!==d.i&&state.board[d.i])moveBoard(d.i,to);
}
canvas.onpointerdown=e=>{if(e.button!==0)return;const p=point(e);if(p.y>=31&&p.y<=103&&p.x>=60&&p.x<=1020){editTitle();return}if(p.y>=565&&p.y<=662&&p.x<625){let slot=p.x>=250?Math.floor((p.x-250)/53):-1;editPriority(slot>=0&&slot<state.priority.length?slot:null);return}const holderSlot=holderSlotAt(p);if(holderSlot>=0){clickHolder(holderSlot);return}if(p.y>=677&&p.y<=1015){const col=Math.round((p.x-190)/350),card=carryCards()[col];if(col>=0&&col<3&&card){if(card.summon)selectSummon('idol');else selectCell(card.i)}return}const i=hit(e);if(i<0)return;if(!state.board[i]){const k=summonAt(i);if(k)beginDrag(e,{source:'summon',key:k,i},canvas);return}selectCell(i);beginDrag(e,{source:'board',i,id:state.board[i].id},canvas)};
window.addEventListener('pointermove',moveDrag,{passive:false});window.addEventListener('pointerup',endDrag);window.addEventListener('pointercancel',cancelDrag);window.addEventListener('blur',()=>{if(drag)cancelDrag()});window.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag)cancelDrag()});
canvas.oncontextmenu=e=>{e.preventDefault();const p=point(e);if(p.y>=565&&p.y<=662&&p.x>=250&&p.x<568){const index=Math.floor((p.x-250)/53);if(index<state.priority.length)removePriority(index);return}
  // Right-click a featured carry card under the board to take it off the cards (the unit stays on the board).
  const hs=holderSlotAt(p);if(hs>=0){
    if(!state.holders[hs])return;const r=holderRect(hs),list=state.holderItems[hs],dx=p.x-r.x,j=Math.floor(dx/33);
    if(p.y>=r.y+r.h-10&&p.y<=r.y+r.h+18&&j>=0&&j<list.length&&dx-j*33<=28){change(()=>{list.splice(j,1)});return}
    if(selectedHolder===hs)selectedHolder=null;change(()=>{state.holders[hs]=null;state.holderItems[hs]=[]});return}
  // Right-click an item under a carry card to take it off; right-click elsewhere on the card to un-feature the unit.
  if(p.y>=677&&p.y<=1015){const col=Math.round((p.x-190)/350),card=carryCards()[col];if(col<0||col>2||!card)return;const u=card.u,ox=190+col*350-127+18,row=p.y>=877&&p.y<=938?'items':(p.y>=954&&p.y<=1015?'alternatives':null),j=Math.floor((p.x-ox)/78);
    if(row&&j>=0&&j<3&&(p.x-ox)-j*78<=61){const list=u[row]||[];if(list[j])change(()=>{list.splice(j,1)});return}
    if(p.y>=862)return; // a near-miss between or beside items must not un-feature the whole card
    const name=cardChamp(card).name;change(()=>{materializeCarries();setSlot(card.summon?'idol':u,null)});toast(`เอา ${name} ออกจากตัวหลักแล้ว`);return}
  const i=hit(e);if(i<0)return;const k=summonAt(i);if(k&&!state.board[i]){toast(`${summonInfo(k).name} จะหายเองเมื่อ ${traitMap[CompModel.SUMMONS[k].trait].name} ไม่ถึง ${CompModel.SUMMONS[k].need}`);return}change(()=>{state.board[i]=null;if(selected===i)selected=-1})};

function undo(){if(!history.length)return toast('ยังไม่มีการแก้ไขให้ย้อนกลับ');state=JSON.parse(history.pop());syncTraits();save();render();renderSelection();renderDesign();renderPriority()}
$('#undo').onclick=undo;document.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo()}if(e.target===canvas){if(e.key==='ArrowRight')selectCell((selected+1)%28);if(e.key==='ArrowLeft')selectCell((selected+27)%28);if(e.key==='ArrowDown')selectCell((selected+7)%28);if(e.key==='ArrowUp')selectCell((selected+21)%28);if(['Delete','Backspace'].includes(e.key)){e.preventDefault();change(()=>state.board[selected]=null)}}});
$('#example').onclick=()=>{change(()=>state=preset());renderDesign();toast('เปิดคอมพ์ตัวอย่างแล้ว')};$('#clear').onclick=()=>{change(()=>{state.board=Array(28).fill(null);state.title='ZALVO COMP';state.titleCustom=false;state.difficulty='none';state.difficultyCustom=false;state.traits=[];state.priority=[];state.holders=[null,null];state.holderItems=[[],[]];state.summons={};state.summonTypes={};state.summonItems={};state.idolCarry=null;selectedSummon=null});renderDesign();toast('ล้างบอร์ดแล้ว กดย้อนกลับเพื่อคืนค่าได้')};$('#export').onclick=exportPNG;
$('#save-json').onclick=()=>downloadBlob(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),'TFT-comp.json');$('#load-json').onclick=()=>$('#file-input').click();$('#file-input').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>1000000)throw Error('ไฟล์ใหญ่เกินไป');const loaded=validate(JSON.parse(await file.text()));change(()=>state=loaded);renderDesign();toast('เปิดคอมพ์แล้ว')}catch(err){toast('เปิดไฟล์ไม่ได้: '+err.message)}finally{e.target.value=''}};
const PRIORITY_MAX=4;
function closePriority(){priorityEditIndex=null;$('#priority-panel').hidden=true}
function editPriority(index=null){
  if(index===null&&state.priority.length>=PRIORITY_MAX)return toast(`ชิ้นส่วนสำคัญได้สูงสุด ${PRIORITY_MAX} ชิ้น`);
  priorityEditIndex=index;
  const hint=()=>$('#priority-target').textContent=priorityEditIndex===null?`เลือกส่วนประกอบ (${state.priority.length}/${PRIORITY_MAX})`:`เปลี่ยนชิ้นส่วนช่อง ${priorityEditIndex+1}`;
  hint();
  $('#priority-library').innerHTML=data.items.filter(i=>i.category==='component').map(i=>`<button data-component="${esc(i.id)}" title="${esc(i.name)}"><img src="${esc(i.image)}" alt="${esc(i.name)}"></button>`).join('');
  $$('[data-component]').forEach(b=>b.onclick=()=>{
    const slot=priorityEditIndex;
    change(()=>{if(slot===null)state.priority.push(b.dataset.component);else state.priority[slot]=b.dataset.component});
    // Adding keeps the list open until it is full; replacing a single slot closes it.
    if(slot!==null||state.priority.length>=PRIORITY_MAX)closePriority();else hint();
  });
  $('#priority-panel').hidden=false;
}
function togglePriorityAdd(){if(!$('#priority-panel').hidden&&priorityEditIndex===null)closePriority();else editPriority()}
function removePriority(index){if(priorityEditIndex!==null)closePriority();change(()=>state.priority.splice(index,1))}
function renderPriority(){
  $('#quick-priority').innerHTML=state.priority.map((id,i)=>`<div class="priority-slot"><button data-edit-priority="${i}" title="เปลี่ยน ${esc(itemMap[id].name)}"><img src="${esc(itemMap[id].image)}" alt="${esc(itemMap[id].name)}"></button><button data-delete-priority="${i}" aria-label="ลบชิ้นส่วน ${i+1}">×</button></div>`).join('')+'<button id="add-priority-slot" aria-label="เพิ่มชิ้นส่วนสำคัญ">+</button>';
  $$('[data-edit-priority]').forEach(b=>{b.onclick=()=>editPriority(+b.dataset.editPriority);b.oncontextmenu=e=>{e.preventDefault();removePriority(+b.dataset.editPriority)}});$$('[data-delete-priority]').forEach(b=>b.onclick=()=>removePriority(+b.dataset.deletePriority));$('#add-priority-slot').onclick=togglePriorityAdd;
}
$('#edit-priority').onclick=togglePriorityAdd;$('#close-priority').onclick=closePriority;
document.addEventListener('pointerdown',e=>{if(!$('#priority-panel').hidden&&!e.target.closest('#priority-panel,#quick-priority,#edit-priority,#artboard'))closePriority()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#priority-panel').hidden)closePriority()});

// ---- Carry cards (3 fixed slots) and item-holder slots (3, independent of the board) ----
let holderTarget=null,selectedHolder=null;
function normalizeCarries(){const used=new Set();for(const u of state.board){if(!u)continue;if(u.carry&&Number.isInteger(u.carrySlot)&&u.carrySlot>=0&&u.carrySlot<3&&!used.has(u.carrySlot))used.add(u.carrySlot);else u.carrySlot=null}
  if(idolMarked()){if(used.has(state.idolCarry))state.idolCarry=[0,1,2].find(k=>!used.has(k))??null;if(state.idolCarry!==null)used.add(state.idolCarry)}
  for(const u of state.board){if(u?.carry&&u.carrySlot==null){let k=0;while(used.has(k))k++;if(k<3){u.carrySlot=k;used.add(k)}else u.carry=false}}
  if(!Array.isArray(state.holders)||state.holders.length!==2)state.holders=[0,1].map(k=>(state.holders||[])[k]||null);
  if(!Array.isArray(state.holderItems)||state.holderItems.length!==2)state.holderItems=[0,1].map(k=>Array.isArray((state.holderItems||[])[k])?state.holderItems[k]:[])}
function carryCards(){const slots=[null,null,null];let any=false;state.board.forEach((u,i)=>{if(u?.carry&&u.carrySlot!=null){slots[u.carrySlot]={u,i};any=true}});if(idolMarked()&&!slots[state.idolCarry]){slots[state.idolCarry]=idolCard();any=true}if(any)return slots;
  const idol=idolCard(),rank=x=>x.summon?99:champMap[x.u.id].cost;
  const fallback=state.board.map((u,i)=>({u,i})).filter(x=>x.u&&x.u.items.length).concat(idol&&idol.u.items.length?[idol]:[]).slice(0,3).sort((p,q)=>rank(p)-rank(q));return [fallback[0]||null,fallback[1]||null,fallback[2]||null]}
// The cards shown automatically (when nobody is marked as a carry) become real carries the moment the user arranges them.
function materializeCarries(){if(state.board.some(u=>u?.carry)||idolMarked())return;carryCards().forEach((card,i)=>{if(card)setSlot(card.summon?'idol':card.u,i)})}
function assignCarry(boardIndex,slot){const who=boardIndex==='idol'?'idol':state.board[boardIndex];if(!who)return;
  change(()=>{materializeCarries();const other=idolMarked()&&state.idolCarry===slot?'idol':state.board.find(x=>x&&x.carry&&x.carrySlot===slot);if(other&&other!==who)setSlot(other,slotOf(who));setSlot(who,slot)});
  toast(`${who==='idol'?summonInfo('idol').name:champMap[who.id].name} เป็นตัวหลักช่อง ${slot+1}`)}
// Label ends near x=737 and the panel ends at x=1055; two 94px slots with a 12px gap (200px) sit centred in that space.
function holderRect(i){return{x:796+i*106,y:585,w:94,h:58}}
function holderSlotAt(p){if(!state||p.y<575||p.y>665)return -1;for(let i=0;i<2;i++){const r=holderRect(i);if(p.x>=r.x&&p.x<=r.x+r.w)return i}return -1}
function drawHolders(editing){const has=(state.holders||[]).some(Boolean);if(has||editing)fitText('ตัวถือของ',625,622,170,27);
  for(let i=0;i<2;i++){const r=holderRect(i),id=state.holders?.[i],c=id&&champMap[id];
    if(c){cover(image(c.image),r.x,r.y,r.w,r.h);fitText(c.name,r.x+r.w/2,r.y-5,r.w+12,16,'#fff','center',700);(state.holderItems?.[i]||[]).forEach((iid,j)=>squareItem(iid,r.x+j*33,r.y+r.h-10,28));if(editing&&selectedHolder===i){ctx.save();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(r.x-1,r.y-1,r.w+2,r.h+2);ctx.restore()}}
    else if(editing){ctx.save();ctx.setLineDash([5,4]);ctx.strokeStyle='#59647a';ctx.lineWidth=1.5;ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.restore();fitText('+',r.x+r.w/2,r.y+r.h/2+8,30,22,'#59647a','center',500)}
    if(editing&&holderTarget===i){ctx.save();ctx.strokeStyle='#e8fa71';ctx.lineWidth=3;ctx.strokeRect(r.x-2,r.y-2,r.w+4,r.h+4);ctx.restore()}}}
function updateHolderHint(){const el=$('#holder-hint');if(holderTarget===null){el.hidden=true;return}el.hidden=false;el.querySelector('span').textContent=`เลือกตัวถือของช่อง ${holderTarget+1} จากรายการด้านล่าง`}
// Click a holder: empty slot -> pick a champion from the list; filled slot -> select it so items can be chosen on the right (click it again to swap the champion).
function clickHolder(i){
  selectedSummon=null;
  if(state.holders[i]){if(selectedHolder===i)holderTarget=holderTarget===i?null:i;else{selectedHolder=i;selected=-1;holderTarget=null}}
  else{holderTarget=holderTarget===i?null:i}
  updateHolderHint();renderSelection();renderItemSlots();render()}
function pickHolder(i){holderTarget=holderTarget===i?null:i;updateHolderHint();render()}
// With advance=true (picking from the list) the highlight moves on to the next empty holder slot until all three are filled.
function setHolder(i,id,advance=false){if(!champMap[id])return;selectedSummon=null;selectedHolder=i;selected=-1;change(()=>{state.holders[i]=id});
  const next=advance?[1].map(k=>(i+k)%2).find(k=>!state.holders[k]):undefined;holderTarget=next===undefined?null:next;updateHolderHint();render();
  toast(`${champMap[id].name} เป็นตัวถือของช่อง ${i+1}`)}
function libraryPick(id){if(holderTarget!==null)setHolder(holderTarget,id,true);else appendChamp(id)}
$('#holder-cancel').onclick=()=>{holderTarget=null;updateHolderHint();render()};
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&holderTarget!==null){holderTarget=null;updateHolderHint();render()}});
init();

document.addEventListener('pointerdown',e=>{if(selectedHolder===null&&holderTarget===null)return;if(e.target.closest('aside,#holder-hint,button,input,select,textarea,#priority-panel,[data-slot]'))return;const cv=e.target.closest('canvas');if(cv&&holderSlotAt(point(e))>=0)return;selectedHolder=null;holderTarget=null;updateHolderHint();renderItemSlots();render()});

// Auto title: strongest unit (items, cost, stars) + biggest non-unique trait, "Reroll" when any unit is 3-star. A user-typed title (titleCustom) always wins.
function autoTitle(){
  const units=state.board.filter(Boolean).filter(u=>champMap[u.id]);
  if(!units.length)return 'ZALVO COMP';
    const best=strongestUnit(units);
  const tiers=CompModel.countTraits(state.board,champMap,traitMap,itemMap).filter(t=>{const b=traitMap[t.id]?.breakpoints||[1];return !(b.length===1&&b[0]===1)&&t.count>=b[0]});
  const top=tiers.slice().sort((p,q)=>q.count-p.count)[0];
  return champMap[best.id].name+(top?' '+traitMap[top.id].name:'')+titleSuffix(units,best);
}
// Title suffix: any 3-star unit = Reroll; otherwise 2+ units of cost 5 or higher = Fast 9; strongest unit of cost 4-5 = Fast 8.
function titleSuffix(units,best){
  if(units.some(u=>Number(u.stars)>=3))return ' Reroll';
  if(units.filter(u=>champMap[u.id].cost>=5).length>=2)return ' Fast 9';
  const cost=champMap[best.id].cost;return cost===4||cost===5?' Fast 8':'';
}
function applyAutoTitle(){if(!state.titleCustom)state.title=autoTitle()}
// Equal power: backline Mage / AD first, then Fighter, then Tank; cost only settles what is still level.
function strongestUnit(units){const line=u=>champMap[u.id].line||0;return units.slice().sort((p,q)=>unitPower(q)-unitPower(p)||line(q)-line(p)||champMap[q.id].cost-champMap[p.id].cost)[0]}
function unitPower(u){return (u.items?.length||0)*3+champMap[u.id].cost*2+((Number(u.stars)||1)-1)*4+(u.carry?2:0)}
// Auto difficulty: 2+ five-cost units = hard; otherwise strongest unit 1-2 cost = easy, higher = medium. Picking a level by hand overrides it.
function applyAutoDifficulty(){
  if(state.difficultyCustom)return;
  const units=state.board.filter(Boolean).filter(u=>champMap[u.id]);
  if(!units.length){state.difficulty='none';return}
  if(units.filter(u=>champMap[u.id].cost>=5).length>=2){state.difficulty='hard';return}
  const best=strongestUnit(units);
  state.difficulty=champMap[best.id].cost<=2?'easy':'medium';
}

// ---- Unlock strip (Set 19 quests): separate panel right of the board, toggle remembered in localStorage (survives clear / reload) ----
const UNLOCK_W=240,UNLOCK_KEY='zalvo-unlock-strip';
const unlockCanvas=$('#unlock-strip'),unlockCtx=unlockCanvas.getContext('2d');unlockCtx.scale(2,2);
function unlockEnabled(){try{return localStorage.getItem(UNLOCK_KEY)!=='0'}catch(e){return true}}
// Phrases that must not be broken apart: "(เลเวล 7+)", a number with its unit, and game terms such as "Beach Pop".
function glueText(text){const G='\u00a0',join=s=>s.replace(/ /g,G);
  return text.replace(/\([^)]*\)/g,join)
    .replace(/(True Damage Akali|K\/DA Akali|True Damage Bling|True Damage|Beach Pop|Ionic Spark|Chain Vest|Baron Nashor)/g,join)
    .replace(/(ถือไอเทม|ต่างกัน|รวม|เลเวล|สเตจ|ทอง|cost) (?=\d)/g,'$1'+G)
    .replace(/(\d[\d,+–]*) (?=(ดาว|ตัว|ชิ้น|ครั้ง|ทอง|ไฟต์|วินาที))/g,'$1'+G)}
function greedyLines(text,max){
  // Break only at ordinary spaces; a glued phrase wider than the card falls back to its own spaces, then to characters.
  const lines=[];let line='';
  const wide=t=>ctx.measureText(t.trim()).width>max;
  for(const tok of text.split(/(?<= )/).flatMap(t=>wide(t)?t.split(/(?<=\u00a0)/):[t])){
    if(ctx.measureText((line+tok).trimEnd()).width<=max){line+=tok;continue}
    if(line.trim()){lines.push(line.trimEnd());line=''}
    const t=tok.trimStart();
    if(!wide(t)){line=t;continue}
    for(const ch of t){if(ctx.measureText(line+ch).width>max&&line){lines.push(line);line=ch}else line+=ch}
  }
  if(line.trim())lines.push(line.trimEnd());
  return lines}
function wrapLines(text,max,maxLines){
  const glued=glueText(text);let lines=greedyLines(glued,max);
  // Even out the lines: use the narrowest width that needs no extra line, so no short word is left alone at the end.
  const longest=Math.max(...glued.split(/[ \u00a0]/).map(w=>ctx.measureText(w).width));
  for(let w=max-4;w>=longest&&w>max*.55;w-=4){const next=greedyLines(glued,w);if(next.length>lines.length||next.some(l=>/^[^(]*\)/.test(l)))break;
    if(Math.max(...next.map(l=>ctx.measureText(l).width))<=Math.max(...lines.map(l=>ctx.measureText(l).width)))lines=next}
  if(lines.length>maxLines){lines.length=maxLines;lines[maxLines-1]=lines[maxLines-1].replace(/.$/,'…')}
  return lines}
function drawUnlockStrip(){
  const on=unlockEnabled();$('#unlock-wrap').hidden=!on;$('.board-row').classList.toggle('has-unlock',on);$('#unlock-toggle').setAttribute('aria-pressed',String(on));
  if(!on||!state||!data)return;
  const main=ctx;ctx=unlockCtx;
  try{
    ctx.clearRect(0,0,UNLOCK_W,1050);ctx.fillStyle='#14171e';ctx.fillRect(0,0,UNLOCK_W,1050);
    ctx.fillStyle='#292e39';ctx.fillRect(0,0,2,1050);
    fitText('ปลดล็อค',16,62,UNLOCK_W-32,34,'#f4f5f8','left',800);fitText('SET 19 · ตัวที่ต้องทำเควส',16,89,UNLOCK_W-32,15,'#a7aebd','left',500);
    ctx.fillStyle='#292e39';ctx.fillRect(0,104,UNLOCK_W,1);
    const seen=new Set(),list=[];for(const u of state.board){if(u&&window.UNLOCKS[u.id]&&!seen.has(u.id)){seen.add(u.id);list.push(u)}}
    list.sort((p,q)=>champMap[q.id].cost-champMap[p.id].cost);
    if(!list.length){fitText('ยังไม่มีตัวที่ต้องปลดล็อค',16,142,UNLOCK_W-32,16,'#a7aebd','left',500)}
    const top=118,gap=10,avail=1050-top-14,ch=Math.min(212,(avail+gap)/Math.max(list.length,1)-gap),pad=12,w=UNLOCK_W-pad*2,plateH=30,compact=ch<130;
    // Largest condition font at which every card still keeps a strip of artwork; shrinks only when the board has many unlock units.
    let size=16,lh,wrapped,textH;
    for(;;size--){lh=size+4;ctx.font=`600 ${size}px "Noto Sans Thai", sans-serif`;wrapped=list.map(u=>wrapLines(window.UNLOCKS[u.id][1],w-14,6));textH=Math.max(2,...wrapped.map(l=>l.length))*lh+10;if(ch-plateH-textH>=(compact?0:36)||size<=12)break}
    list.forEach((u,i)=>{const c=champMap[u.id],name=window.UNLOCKS[u.id][0],t=CARD_THEME[c.cost]||CARD_THEME[7],y=top+i*(ch+gap),artH=compact?0:Math.max(0,ch-textH-plateH),face=compact?plateH:0;
      ctx.fillStyle='#0005';ctx.fillRect(pad+3,y+4,w,ch);
      ctx.fillStyle='#0b1119';ctx.fillRect(pad,y,w,ch);
      if(artH>0){ctx.save();ctx.beginPath();ctx.rect(pad,y,w,artH);ctx.clip();const p=c.image||c.icon;if(!image(p))loadImage(p).catch(()=>{});cover(image(p),pad,y,w,artH);ctx.restore()}
      const plate=ctx.createLinearGradient(0,y+artH,0,y+artH+plateH);plate.addColorStop(0,t.top);plate.addColorStop(1,t.bottom);ctx.fillStyle=plate;ctx.fillRect(pad,y+artH,w,plateH);
      ctx.fillStyle=t.border+'99';ctx.fillRect(pad,y+artH,w,1);
      if(face){const q=c.icon||c.image;if(!image(q))loadImage(q).catch(()=>{});cover(image(q),pad,y,face,face)}
      fitText(name,pad+face+8,y+artH+22,w-52-face,18,'#f0e0b8','left',700);
      ctx.fillStyle='#e6d8b2';ctx.beginPath();ctx.ellipse(pad+w-29,y+artH+16,4.5,5.5,.4,0,Math.PI*2);ctx.fill();fitText(String(c.cost),pad+w-9,y+artH+22,18,17,'#e6d8b2','right',700);
      ctx.font=`600 ${size}px "Noto Sans Thai", sans-serif`;ctx.fillStyle='#eef1f7';ctx.textAlign='left';
      const room=Math.max(1,Math.floor((ch-artH-plateH-6)/lh));
      wrapLines(window.UNLOCKS[u.id][1],w-14,room).forEach((l,k)=>ctx.fillText(l,pad+8,y+artH+plateH+size+5+k*lh));
      ctx.strokeStyle=t.border;ctx.lineWidth=1;ctx.strokeRect(pad+.5,y+.5,w-1,ch-1)});
  }finally{ctx=main}
}
function exportCanvas(){if(!unlockEnabled())return canvas;drawUnlockStrip();const c=document.createElement('canvas');c.width=canvas.width+unlockCanvas.width;c.height=canvas.height;const x=c.getContext('2d');x.drawImage(canvas,0,0);x.drawImage(unlockCanvas,canvas.width,0);return c}
{const baseRender=render;render=function(e){baseRender(e);drawUnlockStrip()}}
$('#unlock-toggle').onclick=()=>{try{localStorage.setItem(UNLOCK_KEY,unlockEnabled()?'0':'1')}catch(e){}drawUnlockStrip();renderChamps()};
drawUnlockStrip();
function lockBadge(c){const u=window.UNLOCKS&&window.UNLOCKS[c.id];if(!u||!unlockEnabled())return '';return `<span class="champ-lock" title="${esc('ต้องปลดล็อค: '+u[1])}"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-7-2a2 2 0 0 1 4 0v2h-4z"/></svg></span>`}
function setupLockFilter(){const box=$('#cost-filters');if($('#lock-filter'))return;const b=document.createElement('button');b.id='lock-filter';b.type='button';b.title='แสดงเฉพาะตัวที่ต้องปลดล็อค';b.innerHTML='<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-7-2a2 2 0 0 1 4 0v2h-4z"/></svg> ล็อค';b.onclick=()=>{lockFilter=!lockFilter;updateLockFilter();renderChamps()};box.appendChild(b);updateLockFilter()}
function updateLockFilter(){const b=$('#lock-filter');if(!b)return;b.hidden=false;b.classList.toggle('active',lockFilter);b.setAttribute('aria-pressed',String(lockFilter))}

// ---- Trait summons (Rock: Infernal Idol, Beach Pop: instruments). They follow the trait count and hold a board hex. ----
var SUMMON_INFO={infernalidol:{name:'Infernal Idol',color:'#e0596a'},drums:{name:'Drums'},maracas:{name:'Maracas'}};
for(const[type,s]of Object.entries(SUMMON_INFO)){s.type=type;s.image=`assets/tft-summon/${type}.webp?v=2`;if(type==='infernalidol')s.splash='assets/tft-summon/infernalidol_splash.webp';s.color||='#4fd0c8'}
function summonType(k){return state.summonTypes?.[k]||CompModel.SUMMONS[k].types[0]}
function summonInfo(k){return SUMMON_INFO[summonType(k)]}
function summonAt(i){return Object.keys(state?.summons||{}).find(k=>state.summons[k]===i)||null}
function syncSummons(){
  const before=Object.keys(state.summons||{});
  state.summonTypes||={};
  state.summons=CompModel.reconcileSummons(state.board,state.summons,CompModel.countTraits(state.board,champMap,traitMap,itemMap));
  const added=Object.keys(state.summons).filter(k=>!before.includes(k));
  // Announced after the caller's own toast so it is not immediately overwritten.
  if(added.length&&summonsReady)setTimeout(()=>toast(`ได้ ${added.map(k=>summonInfo(k).name).join(' + ')} ลงบอร์ด`),0);
  summonsReady=true;
}
var summonsReady;
function moveBoard(from,to){change(()=>{const r=CompModel.moveOnBoard(state.board,state.summons,from,to);state.board=r.board;state.summons=r.summons;selected=state.board[to]?to:-1;if(selected>=0)selectedSummon=null})}
function summonHint(k){toast(k==='idol'?'Infernal Idol แข็งแกร่งขึ้นตามดาวรวมของตัว Rock · ลากเพื่อย้ายช่อง':`${summonInfo(k).name} บัฟตัวที่อยู่ช่องติดกัน · ลากเพื่อย้ายช่อง`)}
function drawSummon(k,i,editing){const s=summonInfo(k),{x,y}=cellPos(i),img=image(s.image);ctx.save();hexPath(x,y);ctx.clip();cover(img,x-50,y-53,100,106);
  const g=ctx.createLinearGradient(0,y,0,y+55);g.addColorStop(0,'#0000');g.addColorStop(1,'#000e');ctx.fillStyle=g;ctx.fillRect(x-50,y,100,55);ctx.restore();
  hexPath(x,y);ctx.strokeStyle=editing&&selectedSummon===k?'#fff':s.color;ctx.lineWidth=3;ctx.stroke();fitText(s.name,x,y+27,82,14,'#fff','center')}
function summonItems(k){state.summonItems||={};return state.summonItems[k]||=[]}
function selectSummon(k){selectedSummon=k;selected=-1;selectedHolder=null;holderTarget=null;updateHolderHint();renderSelection();renderItemSlots();render()}
function renderSummonSelection(){const s=summonInfo(selectedSummon);$('#selection').innerHTML=`<div class="selected-head"><img src="${esc(s.image)}" alt=""><div><strong>${esc(s.name)}</strong><div class="muted">ตัวที่ Rock เรียกออกมา · ใส่ไอเทมได้จากแถบขวา</div></div></div><div class="selection-actions"><button id="idol-carry" class="${idolMarked()?'active':''}">ตัวหลัก</button></div>`;$('#mobile-board').innerHTML='';$('#idol-carry').onclick=toggleIdolCarry}
// Clicking away from the idol (outside the item and champion panels) drops its selection, like the holder frame.
document.addEventListener('pointerdown',e=>{if(!selectedSummon||e.target.closest('aside,button,input,select,textarea,#priority-panel,[data-slot]'))return;const cv=e.target.closest('#artboard');if(cv){const i=hit(e);if(i>=0&&summonAt(i)===selectedSummon&&!state.board[i])return;const q=point(e);if(q.y>=677&&q.y<=1015&&carryCards()[Math.round((q.x-190)/350)]?.summon)return}selectedSummon=null;renderSelection();renderItemSlots();render()});

// ---- The Infernal Idol as a featured (carry) card ----
function idolShown(){return state.summons?.idol!==undefined}
function idolMarked(){return idolShown()&&[0,1,2].includes(state.idolCarry)}
function idolCard(){return idolShown()?{summon:'idol',i:state.summons.idol,u:{id:'idol',stars:1,items:summonItems('idol'),alternatives:[]}}:null}
function cardChamp(card){return card.summon?{summon:true,name:summonInfo('idol').name,image:summonInfo('idol').splash,traits:[CompModel.SUMMONS.idol.trait]}:champMap[card.u.id]}
function slotOf(who){return who==='idol'?(idolMarked()?state.idolCarry:null):(who.carry?who.carrySlot:null)}
function setSlot(who,slot){if(who==='idol')state.idolCarry=slot;else{who.carry=slot!==null&&slot!==undefined;who.carrySlot=who.carry?slot:null}}
function freeCarrySlot(){return [0,1,2].find(k=>!(idolMarked()&&state.idolCarry===k)&&!state.board.some(x=>x?.carry&&x.carrySlot===k))}
function toggleIdolCarry(){const was=idolMarked();change(()=>{materializeCarries();if(was){state.idolCarry=null;return}if(idolMarked())return;const free=freeCarrySlot();if(free===undefined){toast('แสดงตัวหลักได้สูงสุด 3 ตัว');return}state.idolCarry=free})}
