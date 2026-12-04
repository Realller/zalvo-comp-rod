(function(root){
  const BOARD_LAYOUT={x:25,y:143,width:816,height:399,hexWidth:92,hexHeight:106,columns:7,rows:4,stepX:103,stepY:87};
  function boardCellPosition(index){
    const b=BOARD_LAYOUT,gridWidth=b.hexWidth+(b.columns-1)*b.stepX+b.stepX/2;
    return {x:b.x+(b.width-gridWidth)/2+b.hexWidth/2+(index%b.columns)*b.stepX+(Math.floor(index/b.columns)%2)*b.stepX/2,y:b.y+16+b.hexHeight/2+Math.floor(index/b.columns)*b.stepY};
  }
  function boardCellAt(x,y){
    const b=BOARD_LAYOUT;for(let i=0;i<b.columns*b.rows;i++){const c=boardCellPosition(i),dx=Math.abs(x-c.x),dy=Math.abs(y-c.y);if(dx<=b.hexWidth/2&&dy<=b.hexHeight/2&&dy+dx*b.hexHeight/(2*b.hexWidth)<=b.hexHeight/2)return i}return -1;
  }
  function firstEmptySlot(board){return board.findIndex(unit=>!unit)}
  function moveUnit(board,from,to){
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=board.length||to>=board.length||from===to||!board[from])return board;
    const next=board.slice();[next[from],next[to]]=[next[to],next[from]];return next;
  }
  function replaceUnit(previous,id){
    // Choosing the same unit again must not silently change its star setting.
    if(previous?.id===id)return {...previous,items:[...(previous.items||[])],alternatives:[...(previous.alternatives||[])]};
    return {id,stars:previous?.stars||1,items:[...(previous?.items||[])],alternatives:[...(previous?.alternatives||[])],carry:!!previous?.carry,carrySlot:previous?.carrySlot??null,holder:!!previous?.holder};
  }
  function countTraits(board,champions,traits,items){
    const contribution=new Map();
    for(const unit of board.filter(Boolean)){
      const champ=champions[unit.id];if(!champ)continue;
      const ids=new Set([...(champ.traits||[]),...(unit.items||[]).map(id=>items[id]?.traitId).filter(Boolean)]);
      // Duplicates collapse to one contribution (the highest star level for 'stars' traits).
      const identity=champ.name==='Akali'?'Akali':champ.id;
      for(const id of ids){const key=id+'|'+identity;
        // K/DA (countMode 'stars') counts a unit's star level; every other trait counts the unit once.
        const value=traits[id]?.countMode==='stars'?Math.min(3,Math.max(1,Number(unit.stars)||1)):1;
        contribution.set(key,Math.max(contribution.get(key)||0,value))}
    }
    const counts={};for(const [key,value]of contribution){const id=key.split('|')[0];counts[id]=(counts[id]||0)+value}
    return Object.entries(counts).map(([id,count])=>({id,count,breaks:(traits[id]?.breakpoints||[1]).join(' ')})).sort((a,b)=>{
      const rank=t=>(traits[t.id]?.breakpoints||[1]).filter(n=>t.count>=n).length;
      return Number(rank(b)>0)-Number(rank(a)>0)||rank(b)-rank(a)||b.count-a.count||(traits[a.id]?.name||'').localeCompare(traits[b.id]?.name||'');
    });
  }
  const DIFFICULTY={easy:{label:'ง่าย',color:'#00ad5e'},medium:{label:'กลาง',color:'#f5fa23'},hard:{label:'ยาก',color:'#c4182a'},none:{label:'',color:'#9aa0a8'}};
  function parseTitle(value,difficulty){
    const raw=String(value||'ZALVO COMP').slice(0,100),match=raw.match(/\s*\((ง่าย|กลาง|ปานกลาง|ยาก)\)\s*$/);
    const inferred=match?({'ง่าย':'easy','กลาง':'medium','ปานกลาง':'medium','ยาก':'hard'}[match[1]]):'medium';
    return {title:(match?raw.slice(0,match.index):raw).trim()||'ZALVO COMP',difficulty:DIFFICULTY[difficulty]?difficulty:inferred};
  }
  function traitTier(count,trait){
    if(!trait)return 0;const levels=trait.breakpoints||[1];let index=-1;
    levels.forEach((n,i)=>{if(count>=n)index=i});
    if(index<0)return 0;return (trait.tiers||[])[index]||Math.min(index+1,3);
  }
  // Trait summons that occupy a board hex. 'need' is the trait count that brings each one out.
  // Rock 3 = Infernal Idol. Beach Pop 3 = Drums, 5 = Drums + Maracas.
  const SUMMONS={
    idol:{trait:'DA_DemonVision19',need:3,types:['infernalidol'],cells:[3,2,4,1,5,0,6]},
    inst1:{trait:'DA_OceanSong19',need:3,types:['drums'],cells:[24,23,25,22,26,21,27]},
    inst2:{trait:'DA_OceanSong19',need:5,types:['maracas'],cells:[25,23,26,22,24,27,21]}
  };
  // Returns the summons that should be on the board for these trait counts, keeping each one's hex when it is still free.
  function reconcileSummons(board,summons,counts){
    const have=Object.fromEntries((counts||[]).map(t=>[t.id,t.count])),next={},used=new Set();
    const active=Object.keys(SUMMONS).filter(k=>(have[SUMMONS[k].trait]||0)>=SUMMONS[k].need);
    const free=i=>Number.isInteger(i)&&i>=0&&i<board.length&&!board[i]&&!used.has(i);
    for(const k of active){const i=summons?.[k];if(free(i)){next[k]=i;used.add(i)}}
    for(const k of active){if(k in next)continue;const i=[...SUMMONS[k].cells,...board.keys()].find(free);if(i!==undefined){next[k]=i;used.add(i)}}
    return next;
  }
  // Move whatever is on 'from' (unit or summon) to 'to'; the occupant of 'to' takes the old hex.
  function moveOnBoard(board,summons,from,to){
    const next=board.slice(),s={...summons};
    if(from===to||from<0||to<0||from>=board.length||to>=board.length)return {board:next,summons:s};
    const keyAt=i=>Object.keys(s).find(k=>s[k]===i),a=keyAt(from),b=keyAt(to);
    if(!a&&!next[from])return {board:next,summons:s};
    [next[from],next[to]]=[next[to],next[from]];
    if(a)s[a]=to;if(b)s[b]=from;
    return {board:next,summons:s};
  }
  // TFT team planner code: "02" + ten 3-digit hex champion codes (000 = empty slot) + set name.
  // Returns null when the text holds no code. The code carries champions only: no hexes, stars or items.
  function parseTeamCode(text,champions){
    const m=String(text||'').match(/02((?:[0-9a-f]{3}){10})TFTSet(\d+(?:_\d+)?)/i);
    if(!m)return null;
    if(m[2]!=='19')return {set:m[2],ids:[],unknown:0};
    const byCode=new Map(champions.filter(c=>c.code).map(c=>[c.code,c.id])),ids=[];let unknown=0;
    for(const code of m[1].toLowerCase().match(/.{3}/g)){if(code==='000')continue;const id=byCode.get(code);if(id)ids.push(id);else unknown++}
    return {set:m[2],ids,unknown};
  }
  // Starting hexes by role (champion.line): tanks across the front row, fighters behind or beside them, backline from the corners in.
  const TEAM_CELLS={1:[3,2,4,1,5,0,6,10,9,11],2:[1,5,0,6,2,4,10,9,11,8],3:[21,27,22,26,23,25,24,14,20,15]};
  function placeTeam(ids,champions){
    const board=Array(28).fill(null),byId=new Map(champions.map(c=>[c.id,c]));
    const line=id=>byId.get(id)?.line||2;
    for(const id of ids.slice().sort((p,q)=>line(p)-line(q)||byId.get(q).cost-byId.get(p).cost)){
      const i=[...TEAM_CELLS[line(id)],...board.keys()].find(k=>!board[k]);
      if(i!==undefined)board[i]=replaceUnit(null,id);
    }
    return board;
  }
  root.CompModel={parseTeamCode,placeTeam,SUMMONS,reconcileSummons,moveOnBoard,DIFFICULTY,parseTitle,traitTier,replaceUnit,countTraits,firstEmptySlot,moveUnit,BOARD_LAYOUT,boardCellPosition,boardCellAt};
  if(typeof module==='object')module.exports=root.CompModel;
})(typeof window==='object'?window:globalThis);
