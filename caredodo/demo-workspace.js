// In-memory simulation only. Never load the cloud client on this page.
(() => {
  if (window.CARE_INTAKE_CONFIG?.mode !== 'preview') return;
  let staff = new URLSearchParams(location.search).get('role') === 'staff';
  const familyId = 'sample-family';
  const profile = {family:{display_name:'乔安', role:'family'},staff:{display_name:'林悦',role:'staff'}};
  const iso = minutes => new Date(Date.now() - minutes * 60000).toISOString();
  const samples = [
    ['companion','94301','new','每周二和周四下午，想找人陪家人散步、下棋。'],
    ['assist','94040','reviewing','需要协助准备午餐和整理购物清单。'],
    ['home','10002','contacted','希望每周帮忙整理卧室和清洗床单。'],
    ['companion','95014','closed','想了解周末的陪伴安排。']
  ];
  const makeRow = data => ({ id:crypto.randomUUID(),created_at:iso(0), updated_at:iso(0), status:'new', status_history:[], ...data });
  const rows = Array.from({length:13}, (_, i) => {
    const [service,zip,status,message] = samples[i%4];
    return makeRow({service,zip,status,message, user_id:[1,3].includes(i)?familyId:null,
      preferred_language:i%3?'普通话':'English',contact_email:i%4===3?'':`sample-${i+1}@example.com`,
      created_at:iso(i*171+12),updated_at:iso(i*93+12)});
  });
  const notes = new Map();
  for (const row of rows) {
    if (row.status !== 'new') row.status_history.push({status:row.status, at:row.updated_at});
  }
  notes.set(rows[1].id, [{id:crypto.randomUUID(), author_id:'demo-staff-2', created_at:iso(80),
    body:'已核对服务项目，下次沟通时确认方便的时段。'}]);
  const role = () => staff ? 'staff' : 'family';
  const get = id => rows.find(r => r.id===id && (staff || r.user_id===familyId));
  window.CareBackend = {
    isDemo:true,
    getSession:async()=>({user:{id:staff?'demo-ops':familyId,email:role()+'@example.com'}}),
    getProfile:async()=>({...profile[role()]}),
    updateProfile:async values=>Object.assign(profile[role()],values),
    signOut:async()=>location.reload(),
    lookupServiceAreas:async()=>[],
    requestPage:async ({staff:all,status,service,zip,reference,oldest,page,size,countOnly})=>{
      const matches = rows.filter(r=>(all && staff || r.user_id===(staff?'demo-ops':familyId))
        && (!reference || r.id.startsWith(reference)) && (!status || status===r.status) && (!service || service===r.service) && (!zip || zip===r.zip));
      if(countOnly) return {count:matches.length};
      if(oldest) matches.reverse();
      return {rows:matches.slice(page*size,(page+1)*size).map(({id,zip,service,status,created_at,updated_at})=>
        ({id,zip,service,status,created_at,updated_at})),count:matches.length};
    },
    requestDetails:async id=>structuredClone(get(id)),
    staffNotes:async id=>{
      if (!staff || !get(id)) throw Error('Not allowed');
      return (notes.get(id)||[]).slice(0,21);
    },
    addStaffNote:async(id,noteId,body)=>{
      if (!staff || !get(id) || !body.trim() || body.length>500) throw Error('Not allowed');
      const entries=notes.get(id)||[];
      const saved=entries.find(n=>n.id===noteId);
      if (saved) return saved;
      const entry={id:noteId,author_id:'demo-ops',created_at:iso(0),body};
      notes.set(id,[entry,...entries]);
      return entry;
    },
    updateRequestStatus:async(id,status,when)=>{
      const row=get(id);
      if(!staff || !row || row.updated_at!==when) throw Error('Stale');
      row.status=status;
      row.updated_at=iso(0);
      row.status_history.push({status,at:row.updated_at});
      return {id,status,updated_at:row.updated_at};
    },
    submitIntake:async values=>{
      rows.unshift(makeRow({...values,user_id:staff?'demo-ops':familyId,zip:values.zip.slice(0,5)}));
      return {submitted:true,linked:true,id:rows[0].id};
    }
  };
  const bar=document.createElement('div');
  bar.id='demo-bar';
  bar.style.cssText='background:#183e34;color:#fff;display:flex;align-items:center;justify-content:center;padding:9px 14px;gap:14px;flex-wrap:wrap;font-size:14px;text-align:center';
  bar.innerHTML='<span></span><button style="background:white;color:#183e34;padding:8px 15px;border:0;border-radius:6px"></button>';
  const swap=bar.querySelector('button');
  function label(){
    const zh=location.hash.startsWith('#/zh');
    bar.querySelector('span').textContent=zh?'CareDoDo 演示 · 仅限虚构资料，刷新即清空':'CareDoDo demo · Fictional details only. Refresh to reset.';
    swap.textContent=zh?(staff?'切换到家庭端':'切换到运营端'):(staff?'Family view':'Staff view');
  }
  window.addEventListener('hashchange',label);
  label();
  swap.onclick=()=>{
    staff=!staff;
    label();
    const lang=location.hash.startsWith('#/zh')?'zh':'en';
    history.replaceState(null,'','?role='+role()+'#/'+lang+'/account');
    window.dispatchEvent(new Event('hashchange'));
  };
  document.body.prepend(bar);
})();
