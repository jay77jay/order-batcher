// v2.11 分輪出貨補貨後再播種：① 發布時記第幾輪、同專案已發布別輪時提醒換層架 ② 退回待貨的單到播種頁標記取消。執行：cd tests && node v211.e2e.cjs
// 用假 Firebase（記憶體裡的資料庫，不連線）；訂單是虛構的
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v211-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const NM = {A: '海報', B: '毛巾', C: '徽章', D: 'T恤 黑 M', E: '帽子', F: '托特包'};
const o = (i, its) => its.map(([k, q]) => [`YS${String(i).padStart(4, '0')}`, `測試${i}`, `09120${String(10000 + i)}`, `台北市測試路${i}號`, `SKU-${k}`, NM[k], q]);
const rows = []; let n = 0, sd = 7; const R = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
for(let i = 0; i < 40; i++) rows.push(...o(++n, [['A', 1]]));
for(let i = 0; i < 30; i++) rows.push(...o(++n, [['A', 1], ['B', 1]]));
for(let i = 0; i < 20; i++) rows.push(...o(++n, [['C', 1]]));
for(let i = 0; i < 90; i++){ const set = new Set(); const k = 2 + Math.floor(R() * 2); while(set.size < k) set.add('ABCDEF'[Math.floor(R() * 6)]); rows.push(...o(++n, [...set].map(x => [x, 1]))); }
const PH = ['採購單編號', '供應商公司', '庫存貨品名稱', '庫存SKU', '數量', '已收貨', '已收貨單位', '已收貨（損壞）', '狀態'];
const po = (f, q) => book(path.join(TMP, f), [['Worksheet', [PH, PH.map(h => h === '採購單編號' ? 'PO-1' : ''), ...Object.entries(q).map(([k, v]) => PH.map(h => ({'庫存貨品名稱': NM[k], '庫存SKU': 'SKU-' + k, '數量': '500', '已收貨': String(v)})[h] ?? ''))]]]);
// 假 Firebase：set／update 寫進 window.__db（路徑 → 資料），doc().get、collection('rounds').get 從那裡讀
const MOCK = `(()=>{ if(window.__db) return; window.__db={}; window.__upd=[]; window.__n=0; window.__user={email:'boss@test.com',displayName:'主管'};
 const users={'boss@test.com':{name:'主管',warehouses:['汐止倉']}}, J=x=>JSON.parse(JSON.stringify(x));
 const ref=p=>({id:p.split('/').pop(),path:p,get:async()=>({exists:!!__db[p],data:()=>J(__db[p])}),
   collection:sub=>({doc:d=>ref(p+'/'+sub+'/'+d),get:async()=>({docs:Object.keys(__db).filter(k=>k.startsWith(p+'/'+sub+'/')&&k.split('/').length===p.split('/').length+2).map(k=>({id:k.split('/').pop(),data:()=>J(__db[k])}))})})});
 const auth={get currentUser(){return window.__user;},signInWithPopup:async()=>{window.__user={email:'boss@test.com',displayName:'主管'};return {user:window.__user};}};
 fb={auth,db:{collection:name=>({add:async d=>({id:'P'}),doc:id=>name==='hub_settings'?{get:async()=>({exists:true,data:()=>users})}:ref(name+'/'+(id||'TASK'+(++__n))),
   where:()=>({get:async()=>({docs:[],empty:true,size:0})})}),
   batch:()=>{const ops=[];return{set:(r,d)=>ops.push(['s',r.path,J(d)]),update:(r,d)=>ops.push(['u',r.path,J(d)]),commit:async()=>ops.forEach(([t,p,d])=>{ if(t==='s'){__db[p]=d;return;} __upd.push([p,d]);
     Object.entries(d).forEach(([k,v])=>{const ks=k.split('.');let x=__db[p];ks.slice(0,-1).forEach(y=>x=x[y]=x[y]||{});x[ks.at(-1)]=v;});})};}}};
 fbInit=()=>fb; })()`;
(async () => {
  const T = await open(), {ok, end} = checker(); const page = await T.ob();
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.setInputFiles('#file', book(path.join(TMP, 'v211_orders.xlsx'), [['訂單', [H, ...rows]]])); await page.waitForFunction(() => state.result, null, {timeout: 60000}); await wait(800);
  await ev(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; $('#threshold').value = 5; $('#maxKinds').value = ''; $('#sgChunk').value = 50; group(); });
  await ev(() => { const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); }); await page.waitForFunction(() => !!state.rounds, null, {timeout: 10000}); await wait(500);
  const imp = async f => { await ev(() => { activeTab = 'arr'; group(); }); await page.setInputFiles('#mrPoFile', f); await page.waitForSelector('#mrDraftOk', {timeout: 10000}); await page.click('#mrDraftOk'); await wait(400); };
  const openPub = async () => { await ev(MOCK); await ev(() => $('#pubSeed').click()); await page.waitForFunction(() => !$('#sdGo').disabled, null, {timeout: 10000}); return ev(() => $('#sdSum').textContent); };
  const go = async () => { await ev(() => $('#sdGo').click()); await page.waitForFunction(() => /已發布/.test($('#sdMsg').textContent), null, {timeout: 10000}); await ev(() => $('#seedDlg').close()); };
  const tasks = () => ev(() => Object.entries(__db).filter(([k]) => /^seeding_tasks\/[^/]+$/.test(k)).map(([k, v]) => ({id: k.split('/')[1], ...v})));
  const docs = tid => ev(tid => Object.entries(__db).filter(([k]) => k.startsWith(`seeding_tasks/${tid}/rounds/`)).map(([k, v]) => ({path: k, ...v})), tid);
  const lastNote = () => ev(() => { const x = document.querySelector('#noticeBox [data-k="seedcx"] .nt'); return x ? x.innerText : ''; });
  const pull = async id => { page.notes.length = 0; await ev(id => mrPullAsk([].concat(id)), id); await wait(1500); };

  // ---- 第 1 輪發布 ----
  await imp(po('po1.xlsx', {A: 75, B: 40, C: 30, D: 30, E: 20, F: 20}));
  await ev(() => { activeTab = 'batch'; group(); });
  let sum = await openPub(); ok('第 1 輪發布視窗沒有換層架提醒', !/另一個層架/.test(sum), sum); await go();
  let ts = await tasks(); const t1 = ts[0];
  ok('任務文件記第 1 輪（round: 1）', ts.length === 1 && t1.round === 1, JSON.stringify(ts.map(t => t.round)));
  ok('發布紀錄也記輪次', await ev(() => state.published.length === 1 && state.published[0].round === 1));
  // ---- 補貨、第 2 輪發布 ----
  await imp(po('po1b.xlsx', {A: 130, B: 70, C: 60, D: 60, E: 40, F: 40})); await page.click('#mrNext'); await wait(500);
  sum = await openPub(); ok('第 2 輪發布視窗提醒「第 1 輪可能還在播種、請用另一個層架」', /已經發布過「[^」]*第1輪[^」]*」/.test(sum) && /另一個層架/.test(sum), sum);
  await go(); ts = await tasks(); const t2 = ts.find(t => t.id !== t1.id);
  ok('不同輪次不跳重複發布警告、直接發布成第 2 個任務', ts.length === 2 && !(await ev(() => $('#dupDlg').open)));
  ok('第 2 輪任務 round: 2', t2 && t2.round === 2);
  // ---- 退回第 1 輪的散單：播種頁那一籃標取消 ----
  const d1 = await docs(t1.id), w1 = d1.find(d => d.kind !== 'batch'), b1 = d1.find(d => d.kind === 'batch');
  const lo = w1.orders[3];
  await pull(lo.id);
  ok('退回確認視窗寫「會到播種頁標成取消」', page.notes.some(x => /已發布的播種任務裡/.test(x) && /取消/.test(x)), page.notes.join('|'));
  let up = await ev(() => __upd.slice());
  ok('散單：舊任務那一籃寫 flags.<籃號> = 取消', up.some(([p, d]) => p === w1.path && d[`flags.${lo.slot}`] && d[`flags.${lo.slot}`].type === 'cancel' && d[`flags.${lo.slot}`].src === 'order-batcher'), JSON.stringify(up));
  ok('提示寫出第幾波幾號籃', new RegExp(`第 ${w1.no} 波 ${lo.slot} 號籃`).test(await lastNote()), await lastNote());
  ok('第 2 輪任務沒有被寫', up.every(([p]) => !p.includes(t2.id)));
  // ---- 退回批次單 ----
  const bo = JSON.parse(b1.list)[2]; await pull(bo.id); up = await ev(() => __upd.slice());
  ok('批次：寫 issues.<單序> = 取消', up.some(([p, d]) => p === b1.path && d[`issues.${bo.seq}`] && d[`issues.${bo.seq}`].type === 'cancel' && d[`issues.${bo.seq}`].orderId === String(bo.id)), JSON.stringify(up.slice(-1)));
  // ---- 已經檢查完成的籃子：提醒抽包裹 ----
  const lc = w1.orders[6]; await ev(([p, o]) => { o.items.forEach(it => { (__db[p].checked = __db[p].checked || {})[`${o.slot}_${it.k}`] = {by: 'x'}; }); }, [w1.path, lc]);
  await pull(lc.id); ok('已經檢查完成：提醒把包裹抽出來', /已經檢查完成/.test(await lastNote()) && new RegExp(`${lc.slot} 號籃`).test(await lastNote()), await lastNote());
  // ---- 本來就標了取消：不重寫 ----
  const la = w1.orders[8]; await ev(([p, s]) => { (__db[p].flags = __db[p].flags || {})[s] = {type: 'cancel', by: 'x', byName: '同事'}; }, [w1.path, la.slot]);
  let nUp = await ev(() => __upd.length); await pull(la.id);
  ok('本來就是取消：不重複寫', await ev(n => __upd.length === n, nUp) && /本來就標了取消/.test(await lastNote()), await lastNote());
  // ---- 沒登入：不寫，按鈕登入後才寫 ----
  const ln = w1.orders[10]; await ev(() => { window.__user = null; }); nUp = await ev(() => __upd.length); await pull(ln.id);
  ok('沒登入：先不寫，提示有「登入並標記取消」', await ev(n => __upd.length === n, nUp) && await ev(() => [...document.querySelectorAll('#noticeBox .nb')].some(b => /登入並標記取消/.test(b.textContent))));
  await ev(() => [...document.querySelectorAll('#noticeBox .nb')].find(b => /登入並標記取消/.test(b.textContent)).click()); await wait(1500);
  ok('按了登入後寫入', await ev(([p, s]) => ((__db[p].flags || {})[s] || {}).type === 'cancel', [w1.path, ln.slot]));
  // ---- 任務已刪除 ----
  const lg = w1.orders[12]; await ev(id => { delete __db['seeding_tasks/' + id]; }, t1.id); await pull(lg.id);
  ok('任務已刪除：提示請現場手動處理，退回照樣完成', /找不到播種任務/.test(await lastNote()) && await ev(id => !lockAll()[id] && state.rounds.pulled.some(p => p.id === id), lg.id), await lastNote());
  // ---- 退回的單在下一輪重新出，播種會用新單序 ----
  ok('退回的單回到待貨（之後會用新單序出）', await ev(id => state.rounds.pulled.some(p => p.id === id), lo.id));
  // ---- v2.12 同一單退回後在下一輪重新出，再退回一次：要標到這次所在的任務 ----
  await ev(MOCK); await ev(() => { window.__user = {email: 'boss@test.com', displayName: '主管'}; });
  const lr = w1.orders[15]; await pull(lr.id);
  await imp(po('po1c.xlsx', {A: 200, B: 200, C: 200, D: 200, E: 200, F: 200})); await page.click('#mrNext'); await wait(500);
  ok('退回的單在第 3 輪重新出', await ev(id => !!state.result.orders.get(id) && !state.result.orders.get(id).held, lr.id));
  await openPub(); await go(); ts = await tasks(); const t3 = ts.find(t => t.round === 3);
  const in3 = (await docs(t3.id)).find(d => (d.orders || []).some(x => x.id === lr.id) || (d.list && JSON.parse(d.list).some(x => x.id === lr.id)));
  ok('第 3 輪任務裡有這一單', !!in3);
  await ev(t => { const {id, ...d} = t; __db['seeding_tasks/' + id] = d; }, t1);   // 第 1 輪任務放回來（舊的取消在那裡）
  await pull([lr.id, w1.orders[1].id]);
  const cx3 = await ev(([p, id]) => { const d = __db[p]; if(d.kind === 'batch'){ const o = JSON.parse(d.list).find(x => x.id === id); return ((d.issues || {})[o.seq] || {}).type; } const o = d.orders.find(x => x.id === id); return ((d.flags || {})[o.slot] || {}).type; }, [in3.path, lr.id]);
  ok('再退回一次：第 3 輪那一籃標成取消（不會停在第 1 輪的舊取消）', cx3 === 'cancel' && /已在播種頁標記取消 2 單/.test(await lastNote()), cx3 + ' ' + await lastNote());
  ok('沒有錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
