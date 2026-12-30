(() => {
  'use strict';
  const metrics = ['online_user_cnt', 'watch_ucnt', 'leave_ucnt', 'pay_amt', 'pay_cnt'];
  const button = document.createElement('button');
  const label = '生成讲品复盘';
  button.textContent = label;
  button.type = 'button';
  button.style.cssText = 'position:fixed;bottom:22px;left:22px;z-index:10000;background:#275dd7;color:white;padding:10px 17px;border:0;border-radius:8px;font:600 14px system-ui;cursor:pointer;box-shadow:0 2px 9px #0002';
  const room = () => location.pathname === '/talent/live-statement' && new URL(location.href).searchParams.get('live_room_id');
  function place() {
    if (room() && !button.isConnected) document.body.append(button);
    if (!room() && button.isConnected) button.remove();
  }
  place();
  new MutationObserver(place).observe(document.body, {childList:true, subtree:true});

  function readCurrentRoom(id) {
    return new Promise((resolve,reject)=>{
      const key=crypto.randomUUID();
      const event='luopan-export-result-'+key;
      const timer=setTimeout(()=>{window.removeEventListener(event,done);reject(Error('罗盘读取超时，请重试'));},30000);
      function done(reply) {
        clearTimeout(timer);
        try {
          const payload=JSON.parse(reply.detail);
          if(payload.error || payload.id!==id) throw Error(payload.error || '场次已变化');
          resolve(payload);
        } catch(err) { reject(err); }
      }
      window.addEventListener(event,done,{once:true});
      window.dispatchEvent(new CustomEvent('luopan-export-request',{detail:key}));
    });
  }

  function prepareMinutes(trend) {
    const rows = new Map();
    const available = new Set();
    for (const series of Object.values(trend.trend_map || {})) {
      for (const point of series) {
        const key = point.point_name;
        if (!metrics.includes(key)) continue;
        const t = Number(point.date_time);
        if (!Number.isFinite(t) || !point.horizontal) throw Error('分钟时间格式发生变化');
        const row = rows.get(t) || {t, time:point.horizontal};
        if (point.vertical != null && point.vertical !== '' && Number.isFinite(Number(point.vertical))) {
          row[key] = Number(point.vertical) / (key === 'pay_amt' ? 100 : 1);
          available.add(key);
        }
        rows.set(t, row);
      }
    }
    if (!metrics.every(k => available.has(k))) throw Error('罗盘返回的分钟流量或成交指标不完整，请重试');
    return [...rows.values()].sort((a,b) => a.t-b.t);
  }

  function prepareEvents(points) {
    if (!Array.isArray(points)) throw Error('未取得讲解事件列表');
    const rounds = new Map();
    return points.filter(p => p.explain || p.point_type === 4).sort((a,b) => a.date_time-b.date_time).map((p,i) => {
      const e = p.explain;
      const times = /^(\d\d):(\d\d)\s*[~～至-]\s*(\d\d):(\d\d)$/.exec(e?.explain_time || '');
      const stamp = Number(p.date_time);
      if (!times || !Number.isFinite(stamp) || typeof e.prod_name!=='string'||!e.prod_name.trim()) throw Error('有一条讲解的时间或商品无法识别');
      const start = Math.floor(stamp/60)*60;
      const duration = (Number(times[3])*60+Number(times[4])-Number(times[1])*60-Number(times[2])+1440)%1440;
      const round = (rounds.get(e.prod_name)||0)+1;
      rounds.set(e.prod_name,round);
      const amount = String(e.gmv ?? '').trim().replace(/^[¥￥]/,'').replaceAll(',','');
      if (amount && !['-','--'].includes(amount) && !/^\d+(\.\d+)?$/.test(amount)) throw Error('讲解金额格式发生变化');
      return {id:i+1, name:e.prod_name, round, stamp, start, end:start+duration*60, gmv:/^\d/.test(amount)?Number(amount):null};
    });
  }
  const time = t => new Date((t+8*3600)*1000).toISOString().slice(0,19).replace('T',' ');
  function average(rows) {
    const values=rows.map(r=>r.online_user_cnt).filter(Number.isFinite);
    return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
  }
  function sheet(book,name,headers,widths) {
    const s=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1,xSplit:1}]});
    s.columns=headers.map((header,i)=>({header,width:widths[i]}));
    const h=s.getRow(1);
    h.height=30;
    h.font={bold:true,color:{argb:'FFFFFFFF'}};
    h.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF234774'}};
    h.alignment={vertical:'middle'};
    s.autoFilter={from:{row:1,column:1},to:{row:1,column:headers.length}};
    return s;
  }
  function workbook(id,events,minutes) {
    const b=new ExcelJS.Workbook();
    const eventsSheet=sheet(b,'逐轮讲解',['记录号','商品名称','同名商品第几轮','开始时间（到秒）','结束时间（到分）','本轮新增成交额（元）','前3分钟平均在线','讲解中平均在线','后3分钟平均在线','后减前（人）','前／中／后有效分钟数'],[11,62,18,23,22,22,20,20,20,18,26]);
    const minuteSheet=sheet(b,'分钟流量与成交',['分钟','涉及的讲解记录号','这一分钟涉及的商品','实时在线人数','进入直播间人数','直播间离开人数','整场该分钟成交额（元）','整场该分钟成交订单数'],[22,23,65,18,20,20,27,27]);
    for (const e of events) {
      const groups=[
        minutes.filter(m=>m.t>=e.start-180 && m.t<e.start),
        minutes.filter(m=>m.t>e.start && m.t<e.end),
        minutes.filter(m=>m.t>e.end && m.t<=e.end+180)
      ];
      const [pre,mid,post]=groups.map(average);
      eventsSheet.addRow([e.id,e.name,e.round,time(e.stamp),time(e.end).slice(0,16),e.gmv,pre,mid,post,pre!=null&&post!=null?post-pre:null,groups.map(g=>g.filter(m=>m.online_user_cnt!=null).length).join(' / ')]);
    }
    for (const m of minutes) {
      const matching=events.filter(e=>e.start<=m.t && e.end>=m.t);
      minuteSheet.addRow([m.time,matching.map(e=>e.id).join('、'),matching.map(e=>'【'+e.id+'】'+e.name).join('\n'),...metrics.map(k=>m[k]??null)]);
      if (matching.length>1) {
        const r=minuteSheet.lastRow;
        r.getCell(3).alignment={wrapText:true,vertical:'middle'};
        r.height=18*matching.length+8;
      }
    }
    eventsSheet.getColumn(6).numFmt='#,##0.00';
    for(const c of [7,8,9,10]) eventsSheet.getColumn(c).numFmt='0.0';
    minuteSheet.getColumn(7).numFmt='#,##0.00';
    const notes=sheet(b,'怎么看这张表',['项目','说明'],[25,108]);
    for(const pair of [
      ['直播间',id],['数据范围',minutes[0].time+' 至 '+minutes.at(-1).time+'（北京时间）'],
      ['逐轮讲解','一条紫点一行。同名商品按出现顺序编号。记录号可在分钟表中查找。'],
      ['讲解前后','前、后各取最多3个有记录的分钟。讲解中取开始分钟与结束分钟之间的完整分钟。'],
      ['有效分钟数','三项分别对应前、中、后平均在线的样本数。缺少样本时平均值留空。'],
      ['分钟成交','分钟表每分钟仅一行。换款分钟列出所有涉及的记录号，流量与成交只计一次。'],
      ['金额','逐轮表保留紫点的新增成交额。分钟表保留直播间同期成交额。平台未披露订单归入讲解轮次的细则。'],
      ['怎样看变化','筛选商品，看同款多轮是否反复出现相似变化，再结合进房、离开和当时的投流、发券情况判断。']
    ]) notes.addRow(pair);
    const summary=sheet(b,'商品汇总',['商品名称','讲解轮数','有新增的轮数','讲解新增（元）','约用时（分）','零新增用时（分）','首轮新增（元）','首轮用时（分）','返场新增（元）','返场用时（分）','每分钟新增（元）','效率统计轮数','讲中减讲前（人，中位数）','可比轮数','下一场建议','怎么做','回看时间'],[58,14,17,18,18,21,18,18,18,18,22,17,30,16,16,85,24]);
    for(const p of analyze(events,minutes).products.sort((a,b)=>(b.gmv??-1)-(a.gmv??-1))){
      summary.addRow([p.name,p.count,p.win,p.gmv,p.duration,p.zero,p.first.gmv,p.first.duration,p.again,p.returnMin,p.eff,p.valid,p.change,p.comp,p.action,p.tip,time(p.target.stamp)]);
    }
    for(const c of [4,7,9,11])summary.getColumn(c).numFmt='#,##0.00';
    summary.getColumn(13).numFmt='+0.0;-0.0;0.0';
    notes.addRow(['每分钟新增','只纳入有金额且讲解中有至少3个完整分钟记录的轮次。用这些轮次的新增合计除以对应估算时长。']);
    notes.addRow(['在线变化','商品汇总取各可比轮讲中减讲前的中位数。讲前需满3分钟，讲中至少3个完整分钟。这与逐轮表的后减前不同。']);
    notes.addRow(['时长','按起止分钟差估算。同一分钟内起止记为0分钟。无返场或缺少数据的地方留空。']);
    for(const s of b.worksheets)s.autoFilter={from:{row:1,column:1},to:{row:s.rowCount,column:s.columnCount}};
    return b;
  }
  async function run(){
    const original=label;
    const id=room();
    if (!id || button.disabled) return;
    button.disabled=true;
    button.title='';
    button.textContent='正在读取本场数据…';
    try {
      const {points,trend}=await readCurrentRoom(id);
      const events=prepareEvents(points.points), minutes=prepareMinutes(trend);
      const bytes=new Uint8Array(await workbook(id,events,minutes).xlsx.writeBuffer());
      let raw='';
      for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
      if(room()!==id)throw Error('场次已切换，请在目标场次重新生成');
      const result=await chrome.runtime.sendMessage({type:'show',data:{id,events,minutes,xlsx:btoa(raw)}});
      if(!result?.ok)throw Error(result?.error||'请刷新罗盘后重试');
      button.textContent='已打开复盘 · '+events.length+' 轮';
    } catch(error) {
      button.textContent='生成失败 · 点击重试';
      button.title=error.message;
    } finally {
      button.disabled=false;
      setTimeout(()=>{if (!button.disabled) button.textContent=original;},6500);
    }
  }
  button.onclick=run;
})();

