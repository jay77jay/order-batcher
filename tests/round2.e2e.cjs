// v2.04 第二輪新手測試（C1–C7）＋第三輪沙盒試跑（D1–D5）回歸測試。執行：cd tests && node round2.e2e.cjs
// 發布播種用假 Firebase（不連線）；換補貨案件用同網域的 after-service（../../after-service，沒有也能跑，D4 只看確認視窗）
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'round2-'));

// cvs：29 單，7-11／全家／宅配混合；C125 超商缺門市、C126 全家姓名超過 4 字、C127 7-11 缺手機、C128 地址沒寫縣市、C129 台中
function cvsRows(){
  const rows = [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '數量', '物流方式', '取件門市']];
  let n = 0; const add = (it, ship, o = {}) => { n++; rows.push(['C' + (100 + n), o.nm ?? ('黃' + n), o.ph ?? ('09330000' + String(n).padStart(2, '0')), o.ad ?? (ship === '宅配' ? '新北市汐止區大同路' + n + '號' : ''), it, 1, ship, o.st ?? (ship === '宅配' ? '' : ship === '7-11' ? '新工建門市(184841)' : '全家汐止長虹店 050487')]); };
  for(let i = 0; i < 8; i++) add('海報', '7-11');
  for(let i = 0; i < 8; i++) add('海報', '全家');
  for(let i = 0; i < 8; i++) add('海報', '宅配');
  add('海報', '7-11', {st: ''}); add('海報', '全家', {nm: '歐陽娜娜美'}); add('海報', '7-11', {ph: ''});
  add('海報', '宅配', {ad: '汐止區大同路99號'}); add('海報', '宅配', {ad: '台中市南屯區公益路二段1號'});
  return rows;
}
// novice（同第一輪，97 張）
function noviceRows(){
  const rows = [['訂單號碼', '收件人姓名', '收件人手機', '送貨地址', '商品名稱', '商品數量', '送貨方式']];
  let n = 0; const add = (its, o = {}) => { n++; const id = 'A' + (1000 + n);
    its.forEach(([nm, q]) => rows.push([o.id ?? id, '陳' + n, o.ph ?? ('09' + (20000000 + n)), o.ad ?? ('台北市信義區松仁路' + n + '號'), nm, q, o.ship ?? '宅配'])); };
  for(let i = 0; i < 30; i++) add([['T恤 黑 M', 1]]);
  for(let i = 0; i < 20; i++) add([['毛巾', 1], ['貼紙', 1]]);
  const its = ['海報', '帽子', '徽章', '馬克杯', '托特包', '明信片'];
  for(let i = 0; i < 40; i++) add([[its[i % 6], 1], [its[(i + 2) % 6], 1 + (i % 2)]], {ship: i % 3 ? '宅配' : '7-11'});
  add([['海報', 1]], {ph: 912345678}); add([['海報', 1]], {ph: '0912-345-678'}); add([['海報', 1]], {ph: '02-2345678'});
  add([['帽子', 1]], {ad: ''}); add([['帽子', '2個']]); add([['帽子', 0]]); add([['徽章', 1]], {id: ''});
  return rows;
}
// big：420 單（分輪出貨用）
function bigRows(){
  const rows = [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '數量']];
  const its = ['海報', '帽子', '徽章', '馬克杯', '托特包', '明信片', 'T恤 黑 M', 'T恤 白 L', '毛巾']; let s = 7; const R = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for(let n = 1; n <= 420; n++){ const k = n <= 200 ? 1 : 1 + Math.floor(R() * 3), set = new Set(); if(n <= 200) set.add(n % 2 ? '海報' : '帽子'); while(set.size < k) set.add(its[Math.floor(R() * 9)]);
    [...set].forEach(it => rows.push(['P' + n, '吳' + n, '09' + (40000000 + n), (n % 2 ? '台北市' : '台南市') + '中正路' + n + '號', it, 1])); }
  return rows;
}
const CVS = book(path.join(TMP, 'cvs.xlsx'), [['訂單', cvsRows()]]);
const NOVICE = book(path.join(TMP, 'novice.xlsx'), [['訂單', noviceRows()]]);
const BIG = book(path.join(TMP, 'big.xlsx'), [['訂單', bigRows()]]);
// 假 Firebase：記錄寫入，不連線
const MOCK = `(()=>{window.__writes=window.__writes||[];const users={'boss@test.com':{name:'主管',warehouses:['汐止倉']}};
fb={auth:{currentUser:{email:'boss@test.com',displayName:'Boss'}},db:{collection:name=>({add:async d=>{window.__writes.push('add:'+name);return{id:'P'+window.__writes.length}},
 doc:id=>name==='hub_settings'?{get:async()=>({exists:true,data:()=>users})}:{id:'T'+window.__writes.length,path:name+'/'+(id||'auto'),collection:sub=>({doc:d=>({path:name+'/'+sub+'/'+d})})},
 where:()=>({get:async()=>({docs:[],empty:true,size:0})}),get:async()=>({docs:[],empty:true})}),
 batch:()=>({set:(ref)=>window.__writes.push(ref.path),update:(ref)=>window.__writes.push('U:'+ref.path),delete:(ref)=>window.__writes.push('D:'+ref.path),commit:async()=>{}})}};fbInit=()=>{};})()`;

(async () => {
  const {ok, end} = checker(), ERRS = [];
  const page = async (T, w = 1400, h = 900) => { const p = await T.ob(); await p.setViewportSize({width: w, height: h}); await p.waitForTimeout(700); return p; };
  const load = async (p, f, ms = 2000) => { await p.setInputFiles('#file', f); await p.waitForTimeout(ms); };
  const must = p => p.evaluate(() => { const e = document.querySelector('#checklist .ck-must'); return e ? e.innerText : ''; });
  const warn = p => p.evaluate(() => { const e = document.querySelector('#checklist .ck-warn'); return e ? e.innerText : ''; });
  const set = (p, k, v) => p.evaluate(([k, v]) => { const e = $(k); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }, [k, v]);
  const setup = async p => { await p.evaluate(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); }); for(const [k, v] of [['#sender', '易方物流'], ['#cvsSender', '易方物流'], ['#cvsPhone', '0912345678']]) await set(p, k, v); await p.evaluate(() => group()); await p.waitForTimeout(400); };
  const dl = async (p, sel) => { const got = [], h = d => got.push(d); p.on('download', h); await p.evaluate(s => { const e = document.querySelector(s); if(e) e.click(); }, sel);
    for(let i = 0; i < 60 && !got.length; i++) await p.waitForTimeout(100); await p.waitForTimeout(700); p.off('download', h);
    const out = []; let k = 0; for(const d of got){ const f = path.join(TMP, `${Date.now()}_${k++}.bin`); await d.saveAs(f);
      const push = buf => { try{ const wb = XLSX.read(buf, {type: 'buffer'}); out.push(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''})); }catch(e){} };
      const buf = fs.readFileSync(f), z = buf.slice(0, 2).toString() === 'PK' ? await require('jszip').loadAsync(buf) : null;
      if(z && !z.files['[Content_Types].xml']){ for(const e of Object.values(z.files)) if(!e.dir) push(await e.async('nodebuffer')); } else push(buf); }
    return out; };
  const pos = (p, ids) => p.evaluate(ids => Object.fromEntries(ids.map(id => { const o = state.result.orders.get(id); return [id, o ? `${o.batch || '散單'}#${o.seq}` : '無']; })), ids);

  // ================= cvs.xlsx：C1、C3、C4、D2、D4、D5 =================
  {
    const T = await open(); let p = await page(T);
    const low = p => p.evaluate(() => { $('#threshold').value = 5; $('#maxKinds').value = ''; group(); });   // v2.49 預設改 10 單，這裡測的是 5 單一批的排法
    await load(p, CVS); await setup(p); await low(p);
    let m = await must(p), w = await warn(p);
    ok('C1 超商缺手機不算進新竹電話待更正的 🔴', !/電話需要人工確認/.test(m), m);
    ok('C1 🟡 7-11 資料不齊 2 單仍在', /7-11 交貨便 資料不齊 2 單/.test(w), w);
    ok('C3 超商單不算缺收件人地址', !/缺少收件人地址/.test(w + m), w);
    const first = await pos(p, ['C125', 'C126', 'C127']);
    // 便利帶
    await p.evaluate(() => { $('#carrier').value = 'blt'; $('#carrier').dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(500);
    m = await must(p);
    ok('C3 便利帶郵遞區號：超商單不算（🔴 沒有誤報 20 單）', !/郵遞區號/.test(m), m);
    p.notes.length = 0;
    let f = await dl(p, '#dlHct'), rows = f.flatMap(x => x.slice(1));
    ok('C3 便利帶下載不再說 20 張沒有郵遞區號', !p.notes.some(x => /沒有郵遞區號/.test(x)), JSON.stringify(p.notes));
    const c128 = rows.find(r => r[0] === '黃28');
    ok('C4 地址沒寫縣市（汐止區）也補郵遞區號 221', c128 && c128[2] === '221', JSON.stringify(c128));
    ok('C4 新竹／便利帶檔沒有超商單', !rows.some(r => /^黃([1-9]|1[0-6]|2[5-7])$/.test(r[0])), rows.map(r => r[0]).join());
    p.notes.length = 0; await dl(p, '#dlHct');
    ok('D2 便利帶第二次下載：提醒之前下載過', p.notes.some(x => /之前已經下載過便利帶上傳檔/.test(x) && /重複的託運單/.test(x)), JSON.stringify(p.notes));
    // 7-11
    p.notes.length = 0; await dl(p, '#dlSev');
    ok('D2 7-11 第一次下載不提醒', !p.notes.some(x => /之前已經下載過/.test(x)), JSON.stringify(p.notes));
    p.notes.length = 0; await dl(p, '#dlSev');
    ok('D2 7-11 第二次下載提醒', p.notes.some(x => /之前已經下載過 ?7-11 交貨便上傳檔/.test(x)), JSON.stringify(p.notes));
    await p.reload(); await p.waitForTimeout(2500); p.notes.length = 0;
    await dl(p, '#dlSev');
    ok('D2 重新整理後再下載 7-11 也提醒', p.notes.some(x => /之前已經下載過 ?7-11 交貨便上傳檔/.test(x)), JSON.stringify(p.notes));
    p.notes.length = 0; await dl(p, '#dlFam');
    ok('D2 全家第一次下載不提醒', !p.notes.some(x => /之前已經下載過/.test(x)), JSON.stringify(p.notes));
    // D4 刪除專案
    p.notes.length = 0;
    await p.evaluate(() => $('#projDelete').click()); await p.waitForTimeout(2500);
    ok('D4 刪除專案時提醒換補貨案件還在', p.notes.some(x => /換補貨案件管理有 \d+ 筆案件/.test(x) && /不會刪掉/.test(x)), JSON.stringify(p.notes));
    // D5 同一個檔重新匯入
    p = (await T.ctx.pages()).find(x => !x.isClosed()) || p; await p.waitForTimeout(1000);
    await load(p, CVS, 3000); await setup(p); await low(p);
    const again = await pos(p, ['C125', 'C126', 'C127']);
    ok('D5 重新匯入：資料不齊的單留在原本那一批的位置', JSON.stringify(again) === JSON.stringify(first), `第一次 ${JSON.stringify(first)} 第二次 ${JSON.stringify(again)}`);
    ok('D5 C125、C127 在 A1、C126 在 B1', /^A1#/.test(again.C125) && /^A1#/.test(again.C127) && /^B1#/.test(again.C126), JSON.stringify(again));
    const last = await p.evaluate(() => { const r = {}; state.result.groupList.forEach(g => g.subList.forEach(s => { r[s.code] = s.orders.map(o => o.id); })); return r; });
    ok('D5 資料不齊排在所屬批次最後（A1 最後兩張是 C125、C127）', last.A1 && last.A1.slice(-2).join() === 'C125,C127' && last.B1 && last.B1.slice(-1)[0] === 'C126', JSON.stringify(last));
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= novice：C2 贈品、D1 重複發布、D3 解除鎖定、C7 版面 =================
  {
    const T = await open(); let p = await page(T);
    await load(p, NOVICE); await setup(p);
    await p.evaluate(() => { $('#sceneGift').checked = true; $('#sceneGift').dispatchEvent(new Event('change', {bubbles: true})); $('#giftOn').checked = true; $('#giftOn').dispatchEvent(new Event('change', {bubbles: true})); });
    await p.waitForTimeout(400);
    await p.evaluate(() => { const s = $('#gr-type-0'); s.value = 'item'; s.dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(300);
    await set(p, '#gr-sku-0', 'GIFT01'); await set(p, '#gr-name-0', '小卡');
    const cond = 'input[placeholder="商品名稱或 SKU"]';
    await p.fill(cond, '海保'); await p.press(cond, 'Tab'); await p.waitForTimeout(800);
    let m = await must(p);
    ok('C2 買指定商品打錯字（海保）：🔴', /贈品 1（小卡）沒有任何訂單符合/.test(m) && /海保/.test(m), m);
    ok('C2 輸入框旁邊即時紅字', /找不到/.test(await p.evaluate(() => (document.querySelector('.gr-miss') || {}).textContent || '')));
    await p.fill(cond, '海報'); await p.press(cond, 'Tab'); await p.waitForTimeout(800);
    m = await must(p);
    const card = await p.evaluate(() => { const t = state.giftTotals.get('小卡'); return t ? t.batch + t.loose : 0; });
    const want = await p.evaluate(() => [...state.result.orders.values()].filter(o => !o.held && o.items.has('海報')).length);
    ok('C2 改成海報：🔴 消失、小卡 = 買海報的單數', !/贈品/.test(m) && card === want && card > 0, `${m} 小卡 ${card}／${want}`);
    ok('C2 改對後紅字消失', await p.evaluate(() => !(document.querySelector('.gr-miss') || {}).textContent));
    await p.evaluate(() => { const s = $('#gr-type-0'); s.value = 'amount'; s.dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(300);
    await set(p, '#gr-min-0', '100'); await p.waitForTimeout(600);
    m = await must(p);
    ok('C2 金額滿額但沒有單價：🔴', /贈品 1（小卡）沒有任何訂單符合/.test(m) && /單價/.test(m), m);
    await p.evaluate(() => { $('#giftOn').checked = false; $('#giftOn').dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(400);
    // C7 版面
    await p.evaluate(() => document.querySelectorAll('details.fold').forEach(d => d.open = true)); await p.waitForTimeout(200);
    const hw = await p.evaluate(() => document.querySelector('#sgShipVia').parentElement.querySelector('.hint').getBoundingClientRect().width);
    ok('C7 SG 配送方式的說明不再擠成一窄條', hw > 200, String(hw));
    await p.evaluate(() => { activeTab = 'sku'; group(); }); await p.waitForTimeout(400);
    const sw = await p.evaluate(() => { const w = document.querySelector('#panel-sku .tablewrap') || document.querySelector('#panel-sku table').parentElement; return [w.scrollWidth, w.clientWidth]; });
    ok('C7 SKU 對照表 1400px 不用橫向捲動', sw[0] <= sw[1] + 1, JSON.stringify(sw));
    // D1 發布 → 重新整理 → 再發布
    await dl(p, '#dlHct');
    const sp = async () => { if(await p.evaluate(() => $('#spDlg').open)){ await p.evaluate(() => { document.querySelector('[name=spBy][value=us]').click(); $('#spGo').click(); }); await p.waitForTimeout(800); } };   // v2.41 資料不齊的單問廠商有沒有給託運單
    const publish = async () => { await p.evaluate(MOCK); await p.evaluate(() => $('#pubSeed').click()); await p.waitForFunction(() => !$('#sdGo').disabled, null, {timeout: 8000}); await p.evaluate(() => $('#sdGo').click()); await p.waitForTimeout(1200); await sp(); };
    await publish();
    ok('D1 第一次發布有寫入', await p.evaluate(() => window.__writes.length > 0));
    await p.evaluate(() => $('#seedDlg').close());
    await p.reload(); await p.waitForTimeout(2500);
    ok('D1 已發布過：按鈕寫「已發布（再發布一次）」', /已發布（再發布一次）/.test(await p.locator('#pubSeed').innerText()), await p.locator('#pubSeed').innerText());
    await publish();
    const dup = await p.evaluate(() => { const d = $('#dupDlg'); return d && d.open ? d.innerText : ''; });
    ok('D1 再發布跳出警告（寫出何時、哪個任務、幾單）', /已經發布過/.test(dup) && /重複撿貨/.test(dup) && /\d+ 單/.test(dup), dup);
    ok('D1 預設按鈕是取消', await p.evaluate(() => document.activeElement && document.activeElement.id === 'dupNo'));
    await p.evaluate(() => $('#dupNo').click()); await p.waitForTimeout(800);
    ok('D1 按取消不會寫入', await p.evaluate(() => (window.__writes || []).length === 0), await p.evaluate(() => JSON.stringify(window.__writes)));
    await p.evaluate(() => $('#sdGo').click()); await p.waitForTimeout(500);
    await p.evaluate(() => $('#dupYes').click()); await p.waitForTimeout(1200); await sp();
    ok('D1 確定要再發布才寫入', await p.evaluate(() => (window.__writes || []).length > 0));
    await p.evaluate(() => $('#seedDlg').close());
    // D3 解除鎖定
    p.notes.length = 0;
    await p.evaluate(() => $('#lockClear').click()); await p.waitForTimeout(500);
    const un = p.notes.join('\n');
    ok('D3 解除鎖定警告列出新竹上傳檔與播種任務', /新竹上傳檔/.test(un) && /播種任務/.test(un) && /籃號不會跟著改/.test(un), un);
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= big：C5、C6 分輪出貨 =================
  {
    const T = await open(); const p = await page(T);
    await load(p, BIG, 3000);
    await p.evaluate(() => $('#multiRound').click()); await p.waitForTimeout(2500);
    const txt = await p.evaluate(() => { const d = document.querySelector('[data-fold="thr"]'); d.open = true; return d.innerText; });
    ok('C5 分輪出貨時，批次門檻只有一種到貨說法', /「到貨」分頁輸入/.test(txt) && !/「SKU 對照」的「可出數量」填寫/.test(txt), txt.slice(0, 400));
    await p.evaluate(() => { activeTab = 'arr'; group(); }); await p.waitForTimeout(500);
    const inp = p.locator('#mrWrap tr:has-text("海報") input').first();
    await inp.fill('100'); await inp.press('Tab'); await p.waitForTimeout(500);
    const bar = await p.evaluate(() => { const e = $('#mrBarPend'); return e && !e.hidden ? e.innerText : ''; });
    ok('C6 改了數字沒套用：上方提示有 1 項修改還沒套用', /1 項修改還沒套用/.test(bar), bar);
    await p.evaluate(() => $('#mrBarSave').click()); await p.waitForTimeout(1500);
    ok('C6 上方的套用按鈕有作用', await p.evaluate(() => !Object.keys(mrEdit).length && state.result.orders.size - state.result.held.length > 0));
    ERRS.push(...T.errs); await T.browser.close();
  }
  ok('沒有頁面錯誤', !ERRS.length, ERRS.join('\n'));
  end();
})().catch(e => { console.error(e); process.exit(1); });
