function analyze(events,minutes){
  const sum=(a,k)=>a.length&&a.every(r=>Number.isFinite(r[k]))?a.reduce((n,r)=>n+Math.round(r[k]*100),0)/100:null;
  const avg=(a,k='online_user_cnt')=>{const b=a.filter(r=>Number.isFinite(r[k]));return b.length?sum(b,k)/b.length:null};
  const median=a=>{const b=a.filter(Number.isFinite).sort((x,y)=>x-y);return b.length?(b[Math.floor(b.length/2)]+b[Math.floor((b.length-1)/2)])/2:null};
  const byName=new Map();
  const rounds=events.map(e=>{
    const pre=minutes.filter(m=>m.t>=e.start-180&&m.t<e.start);
    const mid=minutes.filter(m=>m.t>e.start&&m.t<e.end);
    const post=minutes.filter(m=>m.t>e.end&&m.t<=e.end+180);
    const duration=(e.end-e.start)/60,short=duration<4;
    const usable=mid.length>=3&&!short;
    const change=usable&&pre.filter(m=>Number.isFinite(m.online_user_cnt)).length===3&&mid.filter(m=>Number.isFinite(m.online_user_cnt)).length>=3?avg(mid)-avg(pre):null;
    const paid=mid.filter(m=>m.pay_amt>0);
    const item={...e,duration,short,usable,change,pre:avg(pre),mid:avg(mid),post:avg(post),enter:avg(mid,'watch_ucnt'),leave:avg(mid,'leave_ucnt'),paid,room:mid.length===duration-1?sum(mid,'pay_amt'):null};
    if(!byName.has(e.name))byName.set(e.name,[]);
    byName.get(e.name).push(item);
    return item;
  });
  const full=minutes.length&&(minutes.at(-1).t-minutes[0].t)/60+1===minutes.length;
  const total=sum(events,'gmv'),room=full?sum(minutes,'pay_amt'):null,orders=full?sum(minutes,'pay_cnt'):null;
  const locked=total===null||total===0;
  const products=[...byName].map(([name,list],index)=>{
    const code=name.match(/[a-zA-Z0-9]{5,}$/)?.[0]||'';
    const title=name.slice(0,name.length-code.length).trim()||name;
    // Remove a repeated shop prefix only when the same prefix occurs on other items.
    const prefix=title.match(/^.{2,12}?(?:女装|丨[^ ]{1,12} )/)?.[0];
    const base=prefix&&(prefix.includes('丨')||[...byName.keys()].some(n=>n!==name&&n.startsWith(prefix)))?title.slice(prefix.length).trim()||title:title;
    const shortName=base.length>18?base.slice(0,6)+'…'+base.slice(-10):base;
    const first=list[0],returns=list.slice(1),valid=list.filter(r=>r.usable&&r.gmv!==null),wins=list.filter(r=>r.gmv>0);
    const gmv=sum(list,'gmv'),again=sum(returns,'gmv'),returnMin=sum(returns,'duration');
    const suspect=list.filter(r=>r.gmv===0&&r.room>0).sort((a,b)=>b.room-a.room)[0];
    const best=valid.filter(r=>r.gmv>0).sort((a,b)=>b.gmv-a.gmv)[0];
    const change=median(list.map(r=>r.change)),longest=list.slice().sort((a,b)=>b.duration-a.duration)[0];
    const focus=list.filter(r=>r.change!==null).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))[0];
    let action,tip,target=longest;
    if(locked){
      action=suspect?'核对订单':'回看讲解';
      target=suspect||focus||longest;
      tip=suspect?'核对付款时间和成交商品，确认订单归属。':'本场缺少可用的讲解成交依据。先对照回放看进房、离开和展示动作。';
    }else if(first.gmv>0&&again===0&&returnMin>0){
      action='少排返场';tip='保留首轮。对比两次开场和优惠，等有人追问或点击回升再返场。';target=returns.slice().sort((a,b)=>b.duration-a.duration)[0];
    }else if(suspect&&!wins.length){
      action='核对订单';tip='先核对同期订单买了哪款，再决定是否减少讲解。';target=suspect;
    }else if(best){
      action=wins.filter(r=>r.usable).length>=2?'保留讲解':'再试一轮';
      tip='先核库存，回看这轮开场和展示。'+(action==='再试一轮'?'下一场安排一次完整讲解，观察能否再次成交。':'下一场保留核心展示，继续对照相近时段的表现。');target=best;
    }else if(wins.length||!valid.length){
      action='再讲一次';tip='讲解过短或数据缺失，先补一次完整讲解，再评估效率。';target=wins[0]||longest;
    }else{
      action='回看讲解';tip='回看用时最长的一轮。先查商品点击和顾客提问，再决定讲多久。';
    }
    return {index,name,code,shortName,list,first,again,returnMin,gmv,change,best,suspect,action,tip,target,focus,
      count:list.length,win:wins.length,duration:sum(list,'duration'),zero:sum(list.filter(r=>r.gmv===0),'duration')??0,
      max:gmv===null?null:Math.max(...list.map(r=>r.gmv)),eff:valid.length?sum(valid,'gmv')/sum(valid,'duration'):null,
      valid:valid.length,comp:list.filter(r=>r.change!==null).length};
  });
  return {rounds,products,room,total,orders,locked};
}
