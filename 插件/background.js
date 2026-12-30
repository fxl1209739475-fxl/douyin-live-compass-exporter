const pending=new Map();
chrome.runtime.onMessage.addListener((msg, sender, reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(msg.type==='show' && sender.url?.startsWith('https://compass.jinritemai.com/talent/live-statement?')){
    const key=crypto.randomUUID();
    pending.set(key,msg.data);
    setTimeout(()=>pending.delete(key),25000);
    chrome.tabs.create({url:chrome.runtime.getURL('viewer.html')+'#'+key})
      .then(()=>reply({ok:true})).catch(e=>{pending.delete(key);reply({error:e.message})});
    return true;
  }
  if(msg.type==='read' && sender.url?.split('#')[0]===chrome.runtime.getURL('viewer.html')){
    reply(pending.get(msg.key)||null);
    pending.delete(msg.key);
  }
});
