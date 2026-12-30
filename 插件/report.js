function showReport(data,saveHTML){
  'use strict';
  const {events,minutes,id,xlsx}=data;
  const {products:P,rounds:R,room,total,orders,locked}=analyze(events,minutes);
  const $=s=>document.querySelector(s);
  const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const fmt=(x,d=0)=>x==null?'—':x.toLocaleString('zh-CN',{maximumFractionDigits:d,minimumFractionDigits:d});
  const yuan=x=>x==null?'—':'¥'+fmt(x,2);
  const avg=x=>x==null?'—':fmt(x,1).replace(/\.0$/,'');
  const delta=x=>x==null?'—':(x>0?'+':'')+avg(x);
  const clock=(t,sec=false)=>new Date((t+28800)*1000).toISOString().slice(11,sec?19:16);
  const date=t=>new Date((t+28800)*1000).toISOString().slice(0,10);
  const start=minutes[0].t,last=minutes.at(-1).t;
  const span=date(start)+'　'+clock(start)+' – '+(date(start)===date(last)?'':date(last)+' ')+clock(last);
  const range=r=>clock(r.start)+'–'+clock(r.end), dur=r=>r.duration||'<1';
  const by=(a,k)=>a.slice().sort((x,y)=>k(y)-k(x))[0];
  const best=by(P.filter(p=>p.best),p=>p.best.gmv);
  const re=by(P.filter(p=>p.action==='少排返场'),p=>p.returnMin);
  const check=by(P.filter(p=>p.suspect),p=>p.suspect.room);
  const flow=by(P.filter(p=>p.focus),p=>Math.abs(p.focus.change));
  const payment=by(minutes.filter(m=>m.pay_amt>0),m=>m.pay_amt);
  const countShort=R.filter(r=>r.short).length;
  const actions=[...new Set(P.map(p=>p.action))];
  document.title='讲品复盘 · '+span;
  let cards=[];
  function card(p,r,label,title,body,color){
    cards.push(`<button class="card ${color}" data-p="${p.index}" data-r="${r.id}"><div class="eyebrow">${label}<span>查看第 ${r.round} 轮 ↗</span></div><h3>${esc(p.shortName)}</h3><b>${title}</b><p>${body}</p></button>`)
  }
  if(!locked&&best){
    const r=best.best;
    card(best,r,'优先试讲',`${range(r)} · 新增 ${yuan(r.gmv)}`,`${r.change==null?'':`平均在线从 ${avg(r.pre)} 人到 ${avg(r.mid)} 人。`}先核库存，回看 ${clock(r.start)}–${clock(Math.min(r.end,r.start+360))} 的开场和展示。`,'green');
  }
  if(!locked&&re){
    card(re,re.target,'减少返场',`首轮 ${yuan(re.first.gmv)} · 返场 ${re.returnMin} 分钟无新增`,`对比 ${clock(re.first.start)} 和 ${clock(re.target.start)} 两轮的讲法。有人追问或点击回升再返场。`,'gold');
  }
  if(check){
    const r=check.suspect;
    card(check,r,'核对订单',`本轮新增 ¥0 · 同期全场 ${yuan(r.room)}`,`核对 ${r.paid.slice(0,3).map(m=>clock(m.t)).join('、')}${r.paid.length>3?' 等时段':''} 买的是哪款。别把全场金额直接算给这件商品。`,'blue');
  }
  if(cards.length<3&&flow){
    const r=flow.focus;
    card(flow,r,'回看流量',`${range(r)} · 平均在线 ${delta(r.change)} 人`,`讲中每分钟平均进房 ${avg(r.enter)} 人、离开 ${avg(r.leave)} 人。回看当时的展示和投流变化。`,'green');
  }
  const stats=[['直播间总成交',yuan(room)],['讲解新增合计',yuan(total)],['全场订单',fmt(orders)+' 单'],['讲解记录',P.length+' 款 · '+R.length+' 轮']];
  const modes=[['gmv','新增成交'],['duration','讲解时长'],['eff','每分钟新增'],['zero','零新增时长'],['again','返场成交'],['up','在线上升'],['down','在线下降']];
  const hint=locked?(total===null?'讲解记录或金额不完整，先核对原记录。':`${R.length} 轮讲解新增都为 0。`)+(payment?`先查 ${clock(payment.t)} 的 ${yuan(payment.pay_amt)} 成交落在哪款，再决定主推。`:'暂不按成交排主推款。')
    :`${P.filter(p=>p.count===1).length} 款只讲了一轮。${P.some(p=>p.win>=2)?'有 '+P.filter(p=>p.win>=2).length+' 款在多轮出现新增，建议对照每轮表现。':'没有一款在多轮都有新增成交。下一场再试一次，别急着定主推。'}`;
  $('#app').innerHTML=`<header><div><div class="brand"><i></i> 直播经营分析　 /　${span}</div><h1>讲品复盘</h1></div><div class="tools"><button id="save">保存网页</button><button id="excel" class="primary">下载 Excel ↓</button></div></header>
    <section class="stats">${stats.map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</section>
    <div class="explain">全场成交按分钟汇总，讲解新增按罗盘的讲解记录汇总。两笔金额不能相加，差额也不能分给某款。${room==null||orders==null||minutes.length!==(last-start)/60+1?'部分分钟数据缺失，请核对原表。':''}</div>
    <div class="sectionTitle"><h2>${locked?'先核对成交，再排品':'下一场怎么排'}</h2><span class="${locked?'warn':''}">${hint}</span></div>
    <div class="cards">${cards.join('')}</div>
    <section class="box"><div class="bar"><h2>逐款看表现 <small id="num"></small></h2><div class="tools"><select id="filter" aria-label="下一场建议"><option value="">全部建议</option>${actions.map(a=>`<option>${a}</option>`).join('')}</select><input type="search" id="q" aria-label="搜商品或款号" placeholder="搜商品名或款号"></div></div>
    <nav>${modes.map(([k,t])=>`<button data-mode="${k}">${t}</button>`).join('')}</nav>
    <p id="help"></p><div class="scroll"><table id="rank"><thead></thead><tbody></tbody></table></div>
    <details id="short"><summary>短轮单独看 · ${countShort} 轮</summary><div class="shorts">${R.filter(r=>r.short).map(r=>`<button data-p="${P.find(p=>p.name===r.name).index}" data-r="${r.id}">${range(r)}　${esc(P.find(p=>p.name===r.name).shortName)}　${yuan(r.gmv)} ↗</button>`).join('')}</div></details></section>
    <details class="box"><summary>每分钟的流量和成交 · ${minutes.length} 条</summary><input id="find" placeholder="输入时间，如 ${clock(start)}" type="search" aria-label="查分钟"><div class="scroll minutes"><table id="mins"><thead><tr>${['时间','在线','进房','离开','全场成交','订单','同期讲解'].map(s=>'<th>'+s+'</th>').join('')}</tr></thead><tbody></tbody></table></div></details>
    <details class="box notes"><summary>统计方法与数据来源</summary><p>罗盘场次 ${esc(id)} · 北京时间。按商品全名归组，第二轮起算返场。用结束分钟减开始分钟估算时长，同一分钟内记 0 分钟。缺失显示 —。</p><p>效率只算有金额且讲中至少有 3 个完整分钟记录的轮次，分子和分母用同一批轮次。零新增时长包含已标为 0 元的短轮。</p><p>在线变化取讲中平均减讲前 3 分钟平均，排除开始和结束分钟。讲前满 3 分钟、讲中至少 3 分钟才比较。同款多轮取差值中位数。逐轮 Excel 另列讲后减讲前。</p><p>讲中流量和全场成交只描述同时发生的情况。换款分钟只在全场计一次。点击转化需要另查商品分析表。</p></details>
    <footer>罗盘讲解与流量导出　·　2.0.0　　仅在本地处理</footer><dialog><button class="close" aria-label="关闭">×</button><article></article></dialog>`;
  function download(content,type,ext){
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));
    a.download='讲品复盘_'+date(start)+'_'+id+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  $('#save').onclick=async()=>{try{download(await saveHTML(),'text/html;charset=utf-8','html')}catch{alert('保存失败，请重新打开报告再试')}};
  $('#excel').onclick=()=>download(Uint8Array.from(atob(xlsx),c=>c.charCodeAt(0)),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx');
  let mode=locked?'up':'gmv',key=locked?'change':'gmv',dir=-1;

  const val=(p,k)=>({first:p.first.gmv,firstMin:p.first.duration,pre:p.focus?.pre,mid:p.focus?.mid,enter:p.focus?.enter,leave:p.focus?.leave}[k]??p[k]);
  const labels={gmv:'讲解新增',duration:'约用时（分）',win:'成交轮数 / 总轮数',zero:'零新增用时（分）',again:'返场新增',change:'在线变化',eff:'每分钟新增',max:'单轮最高',valid:'计入轮数',first:'首轮新增',firstMin:'首轮 / 分',returnMin:'返场 / 分',pre:'讲前在线',mid:'讲中在线',enter:'进房 / 分',leave:'离开 / 分',comp:'可比轮数'};
  const cell=(p,k)=>{
    const v=val(p,k);
    if(v==null)return '—';
    if(k==='win')return p.win+' / '+p.count;
    if(k==='change')return `<b class="${v>0?'pos':v<0?'neg':''}">${delta(v)}</b>`;
    if(['gmv','again','eff','max','first'].includes(k))return yuan(v);
    return avg(v);
  };
  function render(){
    const online=['up','down'].includes(mode);
    const cols=online?['change','comp','pre','mid','enter','leave']:mode==='again'||mode==='zero'?['first','firstMin','again','returnMin','zero','duration']:mode==='eff'?['eff','valid','max','win','duration','gmv']:['gmv','duration','win','zero','again','change'];
    const q=$('#q').value.toLowerCase().trim(),a=$('#filter').value;
    const rows=P.filter(p=>(!a||p.action===a)&&p.name.toLowerCase().includes(q)).sort((p,b)=>{
      const x=val(p,key),y=val(b,key);return x==null?(y==null?0:1):y==null?-1:dir*(x-y)||b.duration-p.duration;
    });
    $('#num').textContent=rows.length+' 款';
    $('#help').textContent=(online?`${R.filter(r=>r.change!=null).length} 轮可比。在线变化取各轮“讲中减讲前”的中位数，右侧人数取变化最大的一轮。`:mode==='eff'?`${countShort} 个短轮已排除。单轮最高和总用时仍包含短轮。`:mode==='again'||mode==='zero'?'第二轮起算返场。没有返场或数据缺失时显示 —。':'按商品全名合并，时长按打点估算。')+' 点列名排序，点商品看每轮。';
    document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.mode===mode));
    $('#rank thead').innerHTML=`<tr><th>商品 / 款号</th>${cols.map(k=>`<th><button data-key="${k}" class="${key===k?'active':''}">${labels[k]} ${key===k?(dir===1?'↑':'↓'):'↕'}</button></th>`).join('')}<th>下一场建议</th></tr>`;
    $('#rank tbody').innerHTML=rows.map((p,i)=>{
      const r=online?p.focus:mode==='again'?p.list.slice(1).sort((a,b)=>b.gmv-a.gmv)[0]:mode==='zero'?by(p.list.filter(r=>r.gmv===0),r=>r.duration):p.target;
      return `<tr data-p="${p.index}" data-r="${(r||p.target).id}"><td><button class="name" title="${esc(p.name)}"><em>${i+1}</em><span>${esc(p.shortName)}<small>${esc(p.code)}${p.count===1?'　仅 1 轮':''}${p.list.some(r=>r.short)?'　含短轮':''}</small></span></button></td>${cols.map(k=>`<td class="${k===key?'sorted':''}">${cell(p,k)}</td>`).join('')}<td><span class="tag ${p.action==='少排返场'?'gold':p.action==='核对订单'?'blue':p.best&&!locked?'green':''}">${p.action}</span>　›</td></tr>`;
    }).join('')||'<tr><td colspan="8">没有符合条件的商品，请更换搜索词或筛选条件。</td></tr>';
  }
  $('#q').oninput=$('#filter').onchange=render;
  function minuteRows(){
    $('#mins tbody').innerHTML=minutes.filter(m=>clock(m.t).includes($('#find').value.trim())).map(m=>`<tr><td>${clock(m.t)}</td><td>${fmt(m.online_user_cnt)}</td><td>${fmt(m.watch_ucnt)}</td><td>${fmt(m.leave_ucnt)}</td><td>${yuan(m.pay_amt)}</td><td>${fmt(m.pay_cnt)}</td><td>${R.filter(r=>r.start<=m.t&&r.end>=m.t).map(r=>{const p=P.find(p=>p.name===r.name);return `<button data-p="${p.index}" data-r="${r.id}" data-t="${m.t}">${esc(p.shortName)} ↗</button>`}).join(' ')}</td></tr>`).join('');
  }
  $('#find').oninput=minuteRows;minuteRows();render();

  const dialog=$('dialog');
  function detail(p,r,t){
    const rows=minutes.filter(m=>m.t>=r.start-180&&m.t<=r.end+180);
    const fields=[['online_user_cnt','在线','#086c69'],['watch_ucnt','进房','#4774ce'],['leave_ucnt','离开','#b88545'],['pay_amt','全场成交','#7451bc']];
    const x=i=>(i+.5)*640/rows.length;
    const plot=([k,label,color])=>{
      const top=Math.max(1,...rows.map(m=>m[k]??0));
      const path=rows.map((m,i)=>m[k]==null?'':(rows[i-1]?.[k]==null?'M':'L')+x(i)+' '+(42-m[k]/top*36)).join(' ');
      const dots=rows.map((m,i)=>m[k]==null?'':k==='pay_amt'?`<line x1="${x(i)}" x2="${x(i)}" y1="42" y2="${42-m[k]/top*36}" stroke="${color}" stroke-width="${Math.min(12,400/rows.length)}"/>`:`<circle cx="${x(i)}" cy="${42-m[k]/top*36}" fill="${color}" r="2.2"/>`).join('');
      return `<div class="track"><small style="color:${color}">${label}</small><svg viewBox="0 0 640 48" preserveAspectRatio="none">${rows.map((m,i)=>m.t>r.start&&m.t<r.end?`<rect x="${x(i)-320/rows.length}" width="${640/rows.length+.1}" height="48" fill="#e6f5f2"/>`:'').join('')}${k==='pay_amt'?'':`<path d="${path}" fill="none" stroke="${color}" stroke-width="2"/>`}${dots}<line class="guide" y1="0" y2="48" stroke="#243a52" stroke-dasharray="3 2"/></svg></div>`;
    };
    $('article').innerHTML=`<small>讲解明细　 /　共 ${p.count} 轮</small><h2>${esc(p.name)}</h2>
      <div class="advice"><b>${p.action}</b>　${p.tip}</div>
      <div class="rounds">${p.list.map(o=>`<button data-p="${p.index}" data-r="${o.id}" class="${o===r?'on':''}">第 ${o.round} 轮　${range(o)}<br>${yuan(o.gmv)} · ${dur(o)} 分钟${o.short?' · 短轮':''}</button>`).join('')}</div>
      <h3>${clock(r.stamp,true)} – ${clock(r.end)}　讲解新增 ${yuan(r.gmv)}</h3>
      <p>平均在线　讲前 ${avg(r.pre)}　→　讲中 ${avg(r.mid)}　→　讲后 ${avg(r.post)}　｜　${r.change==null?'样本不足，暂不比较':'讲中比讲前 '+delta(r.change)+' 人'}</p>
      <p>讲中每分钟平均进房 ${avg(r.enter)} 人，离开 ${avg(r.leave)} 人。${r.short?'本轮过短，不参与效率比较。':''}</p>
      <div class="note">${r.room==null?'讲中没有完整的成交数据。':'讲中完整分钟内，全场成交 '+yuan(r.room)+'。需另查成交商品。'}${r.paid.map(m=>`<button data-t="${m.t}">${clock(m.t)}　${yuan(m.pay_amt)}</button>`).join('')}</div>
      ${rows.length?`<div id="readout"></div><div id="chart">${fields.map(plot).join('')}</div><input type="range" aria-label="选择分钟" min="0" max="${rows.length-1}" id="cursor"><div class="axis"><small>${clock(rows[0].t)}</small><small>浅绿为讲中完整分钟 · 拖动查看数值</small><small>${clock(rows.at(-1).t)}</small></div>`:'此时段没有分钟记录。'}`;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    if(!rows.length)return;
    function mark(i){
      const m=rows[i];
      $('#cursor').value=i;
      $('#readout').innerHTML=`<b>${clock(m.t)}</b> ${fields.map(([k,label])=>`<span>${label} ${k==='pay_amt'?yuan(m[k]):fmt(m[k])}</span>`).join('')}<span>${fmt(m.pay_cnt)} 单</span>`;
      document.querySelectorAll('.guide').forEach(el=>{el.setAttribute('x1',x(i));el.setAttribute('x2',x(i))});
    }
    $('#cursor').oninput=e=>mark(+e.target.value);
    $('#chart').onpointermove=$('#chart').onclick=e=>{
      const rect=$('#chart svg').getBoundingClientRect();
      mark(Math.max(0,Math.min(rows.length-1,Math.floor((e.clientX-rect.left)*rows.length/rect.width))));
    };
    document.querySelectorAll('.note button').forEach(el=>el.onclick=()=>mark(rows.findIndex(m=>m.t===+el.dataset.t)));
    mark(Math.max(0,rows.findIndex(m=>m.t===(t||r.paid[0]?.t||r.start))));
  }
  $('.close').onclick=()=>dialog.close();
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-mode],[data-key],[data-p]');
    if(!el)return;
    const d=el.dataset;
    if(d.mode){mode=d.mode;key=['up','down'].includes(mode)?'change':mode;dir=mode==='down'?1:-1;render()}
    else if(d.key){dir=key===d.key?-dir:-1;key=d.key;render()}
    else if(d.p!==undefined)detail(P[+d.p],R.find(r=>r.id===+d.r),+d.t);
  });
}
