(() => {
  const status = document.getElementById('loadStatus');
  const errors = document.getElementById('loadErrors');
  const buttons = [...document.querySelectorAll('.controls button')];
  buttons.forEach(b=>b.disabled=true);
  const issues=[];
  function report(msg){issues.push(msg);errors.hidden=false;errors.textContent=issues.join('\n');}
  function load(src){return new Promise((resolve,reject)=>{
    const script=document.createElement('script'); script.src=src;
    let failure=null;
    const catchError=e=>{if(e.filename && e.filename===script.src) failure=e.message || 'Lỗi JavaScript';};
    const finish=()=>window.removeEventListener('error',catchError);
    window.addEventListener('error',catchError);
    script.onload=()=>{finish(); failure?reject(Error(failure)):resolve();};
    script.onerror=()=>{finish();reject(Error('Không tải được file'));};
    document.head.appendChild(script);
  });}
  function validate(id,d){
    if (!d || !['fire','water','grass'].includes(d.element) || typeof d.name!=='string' || !d.name.trim() || d.id!==id) return 'Thiếu tên hoặc ID không khớp';
    for(const k of ['atk','def','speed','atkSpeed','attackRange','radius','maxMp']) if(!Number.isFinite(d[k]) || d[k]<0) return 'Chỉ số không hợp lệ: '+k;
    if(!Number.isFinite(d.maxHp??d.hp) || (d.maxHp??d.hp)<=0 || d.radius<=0 || d.maxMp<=0) return 'HP, MP hoặc bán kính không hợp lệ';
    return '';
  }
  async function boot(){
    if(location.protocol==='file:') throw Error('Hãy đóng trang này và chạy START_GAME.bat (cần Python 3).');
    const res=await fetch('/api/characters',{cache:'no-store'});
    if(!res.ok) throw Error('Không đọc được thư mục Slimes. Hãy chạy START_GAME.bat.');
    const files=await res.json();
    window.CHARACTER_REGISTRY=Object.create(null); window.CHARACTER_MODULES=Object.create(null); window.FIGHTER_MODULES=Object.create(null);
    const pools=['CHARACTER_REGISTRY','CHARACTER_MODULES','FIGHTER_MODULES'];
    for(const file of files){
      const before=pools.map(k=>({...window[k]}));
      try{
        await load('Slimes/'+encodeURIComponent(file));
        for(let i=0;i<pools.length;i++) for(const id of Object.keys(before[i])) if(window[pools[i]][id]!==before[i][id]) throw Error('Trùng hoặc sửa ID đã tải: '+id);
        const newIds=Object.keys(window.CHARACTER_REGISTRY).filter(id=>!Object.hasOwn(before[0],id));
        if(!newIds.length) throw Error('Không đăng ký nhân vật mới');
        for(const id of newIds){const err=validate(id,window.CHARACTER_REGISTRY[id]);if(err)throw Error(id+': '+err);}
      }catch(e){for(let i=0;i<pools.length;i++)window[pools[i]]=Object.assign(Object.create(null),before[i]);report(file+': '+e.message);}
    }
    const ids=Object.keys(window.CHARACTER_REGISTRY);
    status.textContent=`${ids.length} nhân vật đã tải / ${files.length} file JS${issues.length?' • '+issues.length+' file lỗi':''}`;
    if(ids.length<2)throw Error('Cần ít nhất hai nhân vật hợp lệ. Sửa thư mục Slimes rồi tải lại trang.');
    let pair; try{pair=JSON.parse(sessionStorage.getItem('slimePair'));}catch{}
    if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||!pair.every(id=>ids.includes(id)))pair=ids.includes('flare')&&ids.includes('aqua')?['flare','aqua']:ids.slice(0,2);
    window.INITIAL_FIGHTERS=pair;
    for(const src of ['elements.js','characters.js','physics.js','match.js','renderer.js','arena.js'])await load(src);
    buttons.forEach(b=>b.disabled=false);
    window.syncFighterPicker?.();
  }
  boot().catch(e=>{report(e.message);status.textContent='Không thể khởi động game';});
})();
