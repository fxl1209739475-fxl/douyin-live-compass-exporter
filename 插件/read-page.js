(() => {
  'use strict';
  const metrics = ['online_user_cnt', 'watch_ucnt', 'leave_ucnt', 'pay_amt', 'pay_cnt'];
  async function read(endpoint, id, extra = {}) {
    const query = new URLSearchParams({live_room_id:id, trend_gap:'minute', ...extra});
    const response = await fetch('/compass_api/author/live/live_room_detail/flow/' + endpoint + '?' + query,
      {credentials:'same-origin', signal:AbortSignal.timeout(25000)});
    if (!response.ok) throw Error('罗盘请求失败（' + response.status + '）');
    const json = await response.json();
    if (!json.data || json.st !== 0 || json.BaseResp?.StatusCode) throw Error('罗盘未返回这场直播的数据，请确认登录后重试');
    return json.data;
  }

  window.addEventListener('luopan-export-request',async event=>{
    const key=event.detail;
    if(typeof key!=='string' || !/^[a-f0-9-]{36}$/.test(key) || location.pathname!=='/talent/live-statement') return;
    const id=new URL(location.href).searchParams.get('live_room_id');
    if(!id) return;
    let payload;
    try {
      const [points,trend]=await Promise.all([read('trend_analysis_point',id),read('trend_analysis_v2',id,{index_selected:metrics.join(',')})]);
      payload={id, points:{points:points.points}, trend:{trend_map:trend.trend_map}};
    } catch(error) { payload={id,error:error.message}; }
    window.dispatchEvent(new CustomEvent('luopan-export-result-'+key,{detail:JSON.stringify(payload)}));
  });
})();
