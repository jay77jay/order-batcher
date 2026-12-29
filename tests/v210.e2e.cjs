// v2.10 新手試用回饋的 11 個問題。執行：node v210.e2e.cjs（全部假資料，期望值寫死）
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v210-'));
const H = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','收件人Email','物流方式','商品編號','商品名稱','數量'];
const row = (id, n, ph, ship = '宅配', addr) => [id, '2026-12-18', n, ph, addr != null ? addr : `台北市中正區路${id}號`, ship === '7-11' ? '7-11,測試門市,100001' : '', id + '@x.com', ship, 'SKU-A', '商品A', 1];
const file = (n, r) => book(path.join(TMP, n), [['工作表1', [H, ...r]]]);
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob();
  const K = p => { const ev = (f, a) => p.evaluate(f, a), w = ms => p.waitForTimeout(ms); return {ev, w,
    cfg: () => ev(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="yc"]').click(); [['#cvsSender','測試'],['#cvsPhone','0966000000'],['#cvsMail','a@b.com'],['#cvsValue','1000'],['#sender','測試'],['#threshold','99']].forEach(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); $(k).dispatchEvent(new Event('change', {bubbles: true})); }); group(); }),
    txt: s => p.locator(s).innerText().catch(() => ''), focus: async () => { await ev(() => dispatchEvent(new Event('focus'))); await w(900); },
    st: () => ev(() => ({f: state.fileName, n: state.parsed.orders.size, a: (state.parsed.orders.get('T1') || {}).addr, lock: !!state.seqLock, up: Object.keys((state.upDone || {}).hct || {}).length})) }; };
  const {ev, w, cfg, txt, st} = K(p);
  const load = async f => { await p.setInputFiles('#file', f); await w(1900); }, swap = async f => { await p.setInputFiles('#replaceFile', f); await w(1500); };
  const click = async (s, ms = 900) => { p.notes.length = 0; await ev(s => document.querySelector(s).click(), s); await w(ms); return p.notes.join('\n'); };
  const dl = async (s, then) => { const g = [], h = d => g.push(d); p.on('download', h); const t = await click(s, 500); if(then){ await p.click(then); } await w(1100); p.off('download', h); const out = [];
    for(const d of g){ const f = path.join(TMP, Date.now() + d.suggestedFilename()); await d.saveAs(f); if(!/zip$/.test(f)){ const x = XLSX.readFile(f); out.push(...XLSX.utils.sheet_to_json(x.Sheets[x.SheetNames[0]], {header: 1, raw: false, defval: ''}).slice(1).map(r => r.join('|'))); } else out.push('ZIP'); } return out; };
  const cases = async () => { const a = await T.as(); await a.waitForTimeout(400); const r = await a.evaluate(() => Object.fromEntries(DB.cases.map(c => [c.orderNo, stLabel(c)]))); await a.close(); await p.bringToFront(); return r; };
  const tab = t => ev(t => { activeTab = t; group(); }, t), notices = () => ev(() => [...document.querySelectorAll('#noticeBox .notice')].map(x => x.innerText));

  // 7 只有表頭；6 選錯檔的提示會收掉
  await load(file('空.xlsx', [])); ok('7 只有表頭：不建專案、說清楚', await ev(() => !state.projectId) && /只有表頭/.test((await notices()).join()), (await notices()).join());
  // 1 兩個分頁
  const src = () => [row('T1','測甲','0912000001'), row('T2','測乙','0912000002'), row('T3','測丙','0912000003')];
  await load(file('a.xlsx', src())); ok('6 匯入成功後，選錯檔的提示收掉', !/只有表頭/.test((await notices()).join()), (await notices()).join());
  await click('#dlHct'); ok('6 沒填寄件人會提示', /要填寄件人/.test((await notices()).join())); await cfg(); await w(900); ok('6 填好後提示收掉', !/要填寄件人/.test((await notices()).join()), (await notices()).join());
  const q = await T.ob(), Q = K(q); await w(1800); const r2 = await T.ob(), R = K(r2); await w(1800);
  ok('1 只是打開：不會誤判', !/另一個分頁/.test(q.notes.join() + r2.notes.join()));
  await dl('#dlHct'); const s2 = src(); s2[0][4] = '新北市板橋區新路9號'; s2.pop(); await swap(file('a新.xlsx', s2)); const A = await st();
  ok('1 這個分頁自己連續存檔不誤判', !/另一個分頁/.test(p.notes.join()) && A.n === 2 && A.lock && A.up === 3, JSON.stringify(A));
  await Q.ev(() => { const e = $('#sender'); e.value = '舊分頁改的'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }); await Q.w(1300);
  ok('1 舊分頁改設定：擋下並提醒', /沒有存/.test(q.notes.join()) && /沒有儲存/.test(await Q.txt('#projStatus')), q.notes.join());
  const z = await T.ob(); await w(1800); ok('1 重新打開：新資料都在', JSON.stringify(await K(z).st()) === JSON.stringify(A), JSON.stringify(await K(z).st())); await z.close();
  await Q.ev(() => [...document.querySelectorAll('#noticeBox .nb')].find(b => /載入最新/.test(b.textContent)).click()); await Q.w(1200);
  ok('1 按「載入最新內容」：換成新的', JSON.stringify(await Q.st()) === JSON.stringify(A) && await Q.ev(() => $('#sender').value) === '測試', JSON.stringify(await Q.st()));
  await Q.ev(() => { const e = $('#sender'); e.value = '再改一次'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }); await Q.w(1300);
  ok('1 載入後可以正常改、正常存', await ev(async () => (await dbGet(state.projectId)).settings.sender) === '再改一次');
  await R.focus(); ok('1 沒改過的分頁切回去：自動換成最新', /已經換成最新/.test(r2.notes.join()) && (await R.st()).n === 2 && await R.ev(() => $('#sender').value) === '再改一次', r2.notes.join());
  await K(p).focus(); ok('1 原本的分頁切回來也自動更新', await ev(() => $('#sender').value) === '再改一次'); await q.close(); await r2.close();
  { const a = await T.ob(), A2 = K(a); await w(1800); await A2.ev(() => { state.phoneDraft = {T1: '0912'}; }); await ev(() => { const e = $('#sender'); e.value = '又改'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }); await w(1300); await A2.focus();
    ok('1 打到一半的電話：不自動換掉，先問', /載入最新內容/.test(a.notes.join()) && await A2.ev(() => state.phoneDraft.T1) === '0912', a.notes.join()); await a.close(); }
  // 11 找不到的單
  const lk = () => ev(() => document.body.innerText); ok('11 找不到的單寫出單序', /找不到（單序 3）/.test(await lk()), (await lk()).match(/鎖定時的.{0,40}/) + '');
  await click('#goneOk'); ok('11 確認過就不再寫', !/找不到（單序/.test(await lk()));

  // 2、3、4、8、10：缺地址、電話待確認
  const b = () => [row('U1','測丁','0912000011'), row('U2','測戊','0912000012','宅配',''), row('U3','測己','09120000'), row('AAT7','測庚','09550000','7-11')];
  await load(file('b.xlsx', b())); await cfg(); let t = await txt('#checklist'); ok('8 標題不再說處理好才能下載，電話寫不擋下載', !/處理好才能下載/.test(t) && /不擋下載/.test(t), t);
  await dl('#dlHct'); await w(900); t = await cases(); ok('3 先建案：待客戶回覆', t.U2 === '待客戶回覆' && t.AAT7 === '待客戶回覆', JSON.stringify(t));
  const b2 = b(); b2[1][4] = '台中市西區補好路8號'; b2[3][3] = '0955000007'; await swap(file('b補.xlsx', b2)); t = await txt('#chgBox');
  ok('10 沒印過的不寫蓋過舊的', !/蓋過舊的/.test(t) && (t.match(/第一次印託運單/g) || []).length === 2, t);
  t = await cases(); ok('3 只補好、還沒下載：狀態不變', t.U2 === '待客戶回覆' && t.AAT7 === '待客戶回覆', JSON.stringify(t));
  await tab('phone'); let r = await dl('#phHct'); ok('補印只有那一單', r.length === 1 && /測戊/.test(r[0]), r.join()); await dl('#dlSev'); await w(600);
  t = await cases(); ok('3 補好並下載後：補寄出貨中', t.U2 === '補寄出貨中' && t.AAT7 === '補寄出貨中', JSON.stringify(t));
  t = await click('#dlHct'); ok('2 補印過的不再說是新的', /這 2 張之前已經下載過/.test(t) && !/是新的/.test(t), t);
  await ev(() => { phoneSet(state.parsed.orders.get('U3'), '0912000013', '手動'); scheduleSave(); group(); });
  r = await dl('#dlHct', '#askCancel'); ok('4 先不下載', !r.length);
  r = await dl('#dlHct', '#askYes'); ok('4 全部重新下載：3 單，補印提醒還在', r.length === 3 && await ev(() => phoneReady().map(o => o.id).join()) === 'U3', r.join('\n'));
  await w(800); await p.reload(); await w(2200); await tab('phone'); ok('4 重新整理後提醒、按鈕都在', await p.locator('#phHct').count() === 1 && await p.locator('#phDone').count() === 1);
  r = await dl('#dlHct', '#askNo'); ok('4 只下載更正好的：1 單，沒上傳過所以不標補印（v2.41）', r.length === 1 && !/【補印】/.test(r[0]) && /0912000013/.test(r[0]) && await ev(() => !phoneReady().length), r.join());
  await ev(() => { phoneSet(state.parsed.orders.get('U3'), '0912000014', '手動'); scheduleSave(); group(); }); await dl('#dlHct', '#askYes'); await click('#phDone'); ok('4 整份重傳過：按了才收起來', await ev(() => !phoneReady().length) && !await p.locator('#phDone').count());
  await w(800);
  // 補好又變不齊 → 退回；再補好、再下載 → 又是補寄出貨中
  { const b3 = b(); b3[2][3] = '0912000014'; b3[3][3] = '0955000007'; await swap(file('b退.xlsx', b3)); await w(900); t = await cases(); ok('3 又變成缺地址：退回待客戶回覆，另一筆不動', t.U2 === '待客戶回覆' && t.AAT7 === '補寄出貨中', JSON.stringify(t));
    const b4 = b3.map(x => x.slice()); b4[1][4] = '台中市西區補好路8號'; b4[1][2] = '測戊二'; await swap(file('b再.xlsx', b4)); await tab('phone'); await dl('#phHct'); await w(600); t = await cases(); ok('3 再補好並下載：補寄出貨中', t.U2 === '補寄出貨中', JSON.stringify(t)); }
  // 隔天又給同一張單
  await load(file('隔天.xlsx', [row('U2','測戊','0912000012','宅配','台中市西區補好路8號'), row('V1','新的','0912000099')])); await cfg(); await w(600);
  ok('3 隔天又給：先請人確認，不會直接叫去暫存區拿', await ev(() => { const o = state.result.orders.get('U2'); return o.held && !o.mk && /^⚠/.test(o.mkWait); }) && /已經補好資料出貨了/.test(await lk()), await ev(() => JSON.stringify(state.mk.hit)));
  // 補好又變不齊
  // 5 分輪還沒到貨
  await load(file('輪.xlsx', [row('W1','測辛','0912000021'), row('AAT8','測壬','0955000008','7-11')])); await cfg(); await ev(() => { const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); }); await w(500);
  ok('5 按鈕不寫全部是超商單', await ev(() => $('#hctNone').hidden && !$('#hctNoArr').hidden));
  for(const s of ['#dlHct', '#dlSev', '#dlPack', '#printBatch', '#dlSg', '#pubSeed', '#dlChk']){ const on = await ev(s => { const e = document.querySelector(s); return !e.disabled && !e.hidden; }, s); if(!on){ console.log('  （' + s + ' 已灰掉）'); continue; } t = await click(s); ok('5 還沒到貨按 ' + s, /還沒有到貨/.test(t) && !/全部是超商|資料不齊/.test(t), t); }
  await ev(() => { mrCommit('測試', [['SKU-A', 0, 9, 1]]); }); await w(500); ok('6 到貨後提示收掉', !/還沒有到貨/.test((await notices()).join()), (await notices()).join());
  ok('6 最多 2 則', await ev(async () => { for(let i = 0; i < 5; i++) notify('測試' + i, 'bad'); await new Promise(r => setTimeout(r, 3200)); notify('最後', 'bad'); return document.querySelectorAll('#noticeBox .notice').length; }) === 2);
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
