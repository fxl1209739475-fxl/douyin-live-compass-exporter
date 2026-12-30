(async()=>{
  const key=location.hash.slice(1);
  const data=JSON.parse(sessionStorage.getItem(key)||'null')||await chrome.runtime.sendMessage({type:'read',key});
  if(!data)throw Error('本次报告已过期，请回罗盘重新生成。');
  try{sessionStorage.setItem(key,JSON.stringify(data))}catch{}
  showReport(data,async()=>{
    const css=await (await fetch('style.css')).text();
    const source=JSON.stringify(data).replaceAll('<','\\u003c');
    return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>讲品复盘</title><style>'+css+'</style><body><main id="app"></main><script>'+analyze.toString()+'\n'+showReport.toString()+'\nconst original="<!doctype html>"+document.documentElement.outerHTML;showReport('+source+',()=>original);</script></body></html>';
  });
})().catch(e=>document.getElementById('app').textContent=e.message);
