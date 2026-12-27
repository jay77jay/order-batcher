// 功能混用的流程（v2.09）：補印只認「真的下載過又改過」、換訂單檔的差異、超商不重複建單、分輪＋電話／託運單／補單。執行：node flow.e2e.cjs [A|B]
// 全部假資料；期望值寫死。分 A（一般專案）、B（分輪）兩段，可以同時跑。
const {open, checker, book, XLSX, path, fs, NM} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'flow-')), only = process.argv[2] || '';
const H = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','收件人Email','物流方式','商品編號','商品名稱','數量'];
const row = (id, n, ph, ship = '宅配', k = 'A') => [id, '2026-12-18', n, ph, `台北市中正區路${id}號`, ship === '7-11' ? '7-11,測試門市,100001' : '', id + '@x.com', ship, 'SKU-' + k, '商品' + k, 1];
const file = (n, r) => book(path.join(TMP, n), [['工作表1', [H, ...r]]]);
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), ev = (f, a) => p.evaluate(f, a), w = ms => p.waitForTimeout(ms);
  const load = async f => { await p.setInputFiles('#file', f); await w(1900); };
  const swap = async f => { await p.setInputFiles('#replaceFile', f); await w(1500); };
  const cfg = (th = 99) => ev(th => { setMode('project', true); document.querySelector('input[name="outSys"][value="yc"]').click(); [['#cvsSender','測試'],['#cvsPhone','0966000000'],['#cvsMail','a@b.com'],['#cvsValue','1000'],['#sender','測試'],['#threshold',String(th)]].forEach(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); $(k).dispatchEvent(new Event('change', {bubbles: true})); }); group(); }, th);
  const tab = t => ev(t => { activeTab = t; group(); }, t), txt = s => p.locator(s).innerText().catch(() => ''), has = s => p.locator(s).count();
  const dl = async s => { const g = [], h = d => g.push(d); p.on('download', h); p.notes.length = 0; await ev(s => document.querySelector(s).click(), s); for(let i = 0; i < 25 && !g.length; i++) await w(100); await w(450); p.off('download', h); const out = [];
    for(const d of g){ const f = path.join(TMP, Date.now() + d.suggestedFilename()); await d.saveAs(f); const add = b => { const x = XLSX.read(b, {type: 'buffer'}); out.push(...XLSX.utils.sheet_to_json(x.Sheets[x.SheetNames[0]], {header: 1, raw: false, defval: ''}).slice(1).map(r => r.join('|'))); };
      if(/zip$/.test(f)){ const z = await require(path.join(NM, 'jszip')).loadAsync(fs.readFileSync(f)); for(const [n, e] of Object.entries(z.files)) if(!/待修正/.test(n)) add(await e.async('nodebuffer')); } else add(fs.readFileSync(f)); } return out; };
  const fix = (id, v) => ev(([id, v]) => { phoneSet(state.parsed.orders.get(id), v, '手動'); scheduleSave(); group(); }, [id, v]);
  const cases = async () => { const a = await T.as(); await a.waitForTimeout(400); const r = await a.evaluate(() => Object.fromEntries(DB.cases.map(c => [c.orderNo, stLabel(c)]))); await a.close(); await p.bringToFront(); return r; };
  const names = a => (a.join('\n').match(/測[甲乙丙丁戊]/g) || []).join();

  if(only !== 'B'){
    const src = () => [row('T1','測甲','0912000001'), row('T2','測乙','09120000'), row('T3','測丙','0912000003'), row('T4','測丁','0912000004')];
    await load(file('a.xlsx', src())); await cfg(2); await ev(() => $('#lockNow').click()); await fix('T2', '0912000002'); await tab('phone');
    ok('只鎖定、還沒下載過：更正電話不會叫你補印', !await has('#phHct'));
    let r = await dl('#dlHct'); ok('主檔用更正後的電話，只有一張', r.filter(x => /測乙/.test(x)).length === 1 && /0912000002/.test(r.join()), r.join('\n'));
    const s = src(); s[0][3] = '0955000001'; s[2][4] = '高雄市左營區新路9號'; s[1][3] = '0912000002'; s[1][8] = 'SKU-B'; s[1][9] = '商品B'; s.length = 3;
    await swap(file('a2.xlsx', s)); let b = await txt('#chgBox');
    ok('換訂單檔：退票、電話、地址、商品都列出來', /3 單資料改過/.test(b) && /少了已經鎖定的單/.test(await txt('#checklist')) && /0912000001 → 0955000001/.test(b) && /地址/.test(b) && /商品A×1 → 商品B×1/.test(b), b);
    ok('改了商品的單移出批次、單序不變', await ev(() => { const o = state.result.orders.get('T2'); return o.batch === '' && o.seq === state.seqLock.map.T2.seq && state.result.groupList.every(g => g.subList.every(x => x.orders.every(y => y.id !== 'T2'))) && state.result.loose.includes(o); }));
    await tab('phone'); b = await txt('#panel-phone'); ok('電話、地址、商品改過的要補印，並寫哪裡改過', /要補印：商品或數量改過/.test(b) && /要補印：電話改過/.test(b) && /要補印：地址改過/.test(b) && await ev(() => phoneReady().map(o => o.id).sort().join()) === 'T1,T2,T3', b);
    r = await dl('#phHct'); ok('補印檔只有這三單、標【補印】', r.length === 3 && r.every(x => /【補印】/.test(x)) && /0955000001/.test(r.join()) && /左營/.test(r.join()), r.join('\n'));
    ok('補印後不再提醒', !await has('#phHct')); await p.locator('#chgAll').check(); await p.click('#chgOk'); await w(300); ok('處理好了就收起來', !await has('#chgBox')); ok('收起來後，改商品的單仍不回原批次', await ev(() => state.result.orders.get('T2').batch === ''));
    s.push(row('T9','測戊','0912000009')); await swap(file('a3.xlsx', s)); await tab('phone'); r = await dl('#phHct'); ok('後來才加入的單：單獨下載，不標補印', r.length === 1 && /測戊/.test(r[0]) && !/補印/.test(r[0]), r.join('\n'));
    await ev(() => { const c = $('#sender'); c.value = '剛改的'; c.dispatchEvent(new Event('input', {bubbles: true})); c.dispatchEvent(new Event('change', {bubbles: true})); }); await p.reload(); await w(2200); ok('剛改完立刻重新整理：有存到', await ev(() => $('#sender').value) === '剛改的'); await tab('phone');
    ok('放進上傳檔後單序固定', await ev(() => !!state.seqLock.map.T9) && !await has('#phHct'));
    await w(900); await p.reload(); await w(2200); ok('重新整理後一樣', await ev(() => state.result.orders.get('T2').batch === '' && !phoneReady().length && !chgList().length && state.seqLock.map.T9.seq === state.result.orders.get('T9').seq));
    // 舊專案（v2.02 以前）沒有 hctGot：照舊規則
    await ev(async () => { const x = await dbGet(state.projectId); delete x.hctGot; delete x.cvsGot; delete x.chg; x.phoneFix = {T1: {phone: '0955000077', from: '0955000001', src: '手動', at: 1}}; await dbPut(x); await openProject(await dbGet(x.id)); }); await w(700);
    ok('舊專案打開：更正過還沒補印的照樣列出，其他不誤報', await ev(() => phoneReady().map(o => o.id).join()) === 'T1');
    // 解除鎖定再排：舊紀錄不留
    await ev(() => $('#lockClear').click()); await w(300); await ev(() => $('#lockNow').click()); await w(300); ok('解除鎖定重排後，不會說之前下載過', !await ev(() => phoneReady().length || Object.keys(state.hctGot).length));
    // 超商
    await load(file('c.xlsx', [row('AAT001','測甲','0955000001','7-11'), row('AAT002','測乙','09550000','7-11'), row('AAT003','測丙','0955000003','7-11')])); await cfg();
    r = await dl('#dlSev'); ok('超商第一次：2 單', names(r) === '測甲,測丙' || names(r) === '測丙,測甲', names(r)); await fix('AAT002', '0955000002');
    r = await dl('#dlSev'); ok('更正後再下載：只有那一單', names(r) === '測乙' && /只放還沒下載過/.test(p.notes.join()), names(r) + p.notes.join());
    r = await dl('#dlSev'); ok('都下載過：先提醒會重複建單，才重下全部', r.filter(x => /測[甲乙丙]/.test(x)).length === 3 && /不要再上傳一次/.test(p.notes.join()), p.notes.join());
  }
  if(only !== 'A'){
    const rounds = () => ev(() => { const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); state.rounds.noShare = 1; group(); });   // v2.23 不共用到貨
    const arr = o => ev(o => mrCommit('測試', Object.entries(o).map(([k, q]) => ['SKU-' + k, mrCum('SKU-' + k), q, 1])), o), go = async i => { await ev(i => mrGoto(i), i); await w(250); };
    await load(file('r.xlsx', [row('R1','測甲','0912000001'), row('R2','測乙','09120000'), row('AAT005','測丙','0955000005','7-11'), row('R3','測丁','0912','宅配','B'), row('AAT006','測戊','0955000006','7-11','B')])); await cfg(); await rounds(); await arr({A: 9});
    await dl('#dlHct'); await arr({B: 9}); await ev(() => mrNext()); await w(300); await dl('#dlHct'); await tab('phone');
    let t = await txt('#panel-phone'); ok('看第 2 輪，第 1 輪的待更正電話也在', /測乙/.test(t) && /測丁/.test(t), t);
    const seq = await ev(() => ({r2: lockAll().R2.seq, c5: lockAll().AAT005.seq}));
    await p.setInputFiles('#phFile', book(path.join(TMP, '回.xlsx'), [['a', [['訂單編號','收件人','正確電話'], ['R2','測乙','0912000002']]]])); await w(600);
    ok('在第 2 輪上傳第 1 輪的更正：有套用', /更正了 1 單/.test(await txt('#phLog')), await txt('#phLog'));
    let r = await dl('#phHct'); ok('補印：單序對、備註不會寫成 [2-散]', r.length === 1 && r[0].startsWith(seq.r2 + '|') && /【補印】/.test(r[0]) && !/2-散/.test(r[0]), r.join('\n'));
    await go(-1); await fix('R3', '0912000003'); await tab('phone'); r = await dl('#phHct'); ok('「全部」補印第 2 輪的單：備註是 [2-散]', r.length === 1 && /\[2-散\]/.test(r[0]), r.join('\n')); await go(1);
    const L = path.join(TMP, 'w.html'); fs.writeFileSync(L, '<html><body>' + [['AAT005','F12345670005','測丙'], ['AAT006','F12345670006','測戊']].map(([i, c, n]) => `<div><div class="div_frame">統一超商 交貨便 交貨便服務代碼：${c} 寄貨訂單編號：${i} 取件人：${n}</div></div>`).join('') + '</body></html>');
    await tab('wb'); await p.setInputFiles('#wbFile', L); await w(900); t = await txt('#panel-wb');
    ok('第 2 輪上傳第 1 輪的託運單：兩張都記到，並註明別輪', await ev(() => Object.keys(state.wbGot).sort().join()) === 'AAT005,AAT006' && /1 張是別輪的單/.test(t), t.slice(0, 900));
    await go(-1); r = await dl('#dlSg'); ok('合併出庫單 5 單都在', r.length === 5, r.join('\n')); await go(1);
    await ev(s => { $('#cvsMarkSeq').value = s; cvsMarkAdd(); }, String(seq.c5)); await w(300); ok('在第 2 輪可以標第 1 輪的超商單', await ev(() => !!state.cvsMarks.AAT005));
    await w(900); ok('標記後換補貨有建案', /AAT005/.test(Object.keys(await cases()).join()));
    // 分輪＋補單
    await load(file('原.xlsx', [1, 2].map(i => row('AAT10' + i, '測甲' + i, '095520000' + i, '7-11')))); await cfg(); ok('商品跟分輪專案重疊：先問是不是同一批貨（v2.27）', await has('#mrAsk') === 1); await p.click('#mrAsk [data-mrask=""]'); await w(300); await ev(() => { state.cvsMarks = {AAT101: '門市查不到', AAT102: '門市查不到'}; group(); $('#lockNow').click(); }); await w(1000);
    await load(file('大.xlsx', [row('AAT101','測甲1','0955200001'), row('AAT102','測甲2','0955200002'), row('N1','新一','0912100001'), row('N2','新二','0912100002'), row('N3','新三','0912100003')])); await cfg(); await rounds(); await arr({A: 2}); await w(300); await ev(() => $('#lockNow').click()); await w(900);
    ok('補寄不佔到貨', await ev(() => mrUsed().get('SKU-A')) === 2 && (await cases()).AAT101 === '補寄出貨中');
    await p.locator('[data-mkdec][data-id="AAT101"]').selectOption('new'); await w(900);
    ok('鎖定後改當新單：扣到貨，多配有警告', await ev(() => mrUsed().get('SKU-A') === 3 && mrOver().size === 1)); t = await cases(); ok('換補貨收回那一筆，另一筆不動', t.AAT101 === '待客戶回覆' && t.AAT102 === '補寄出貨中', JSON.stringify(t));
    await p.locator('[data-mkdec][data-id="AAT101"]').selectOption('reship'); await w(900); ok('改回補寄：貨放回來', await ev(() => mrUsed().get('SKU-A') === 2 && !mrOver().size));
    await arr({A: 5}); await ev(() => mrNext()); await w(600); t = await txt('#mkBox'); ok('第 2 輪：第 1 輪已補寄的不會又列成還沒補齊', /補寄 2 單/.test(t) && !/要確認/.test(t) && await ev(() => !JSON.stringify(mkRest()).includes('AAT10')), t);
    await ev(() => $('#lockNow').click()); await w(900); t = await cases(); ok('鎖第 2 輪後，換補貨不受影響', t.AAT101 === '補寄出貨中' && t.AAT102 === '補寄出貨中', JSON.stringify(t));
    ok('每張單只在一輪、沒有多配', await ev(() => { const ids = state.rounds.list.flatMap(r => Object.keys((r.lock || {map: {}}).map)); return ids.length === new Set(ids).size && !mrOver().size; }));
    // 分輪＋換檔改商品
    await ev(() => mrGoto(0)); await w(300); const s = [row('AAT101','測甲1','0955200001'), row('AAT102','測甲2','0955200002'), row('N1','新一','0912100001'), row('N2','新二','0912100002','宅配','B'), row('N3','新三','0912100003')];
    await swap(file('大2.xlsx', s)); await tab('arr'); ok('分輪換檔：用分輪的提醒，不重複出現兩個', await has('#mrChg') === 1 && await has('#chgBox') === 0 && /商品A×1 → 商品B×1/.test(await txt('#mrChg')), await txt('#mrChg'));
  }
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
