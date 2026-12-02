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
  root.CompModel={DIFFICULTY,parseTitle,traitTier,replaceUnit,countTraits,firstEmptySlot,moveUnit,BOARD_LAYOUT,boardCellPosition,boardCellAt};
  if(typeof module==='object')module.exports=root.CompModel;
})(typeof window==='object'?window:globalThis);
