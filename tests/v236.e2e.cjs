// v2.36 送去分段列印：散單照播種波次分批、蓋籃號；發布後取消／換商品，籃號不跑掉。全部假資料、不送印。
// 執行：node v236.e2e.cjs [截圖路徑]（print-split.html 讀隔壁 shipment 資料夾，或用 PS_HTML 指定）
const {open, checker, book, path, fs} = require('./lib.cjs');
const PS = process.env.PS_HTML || path.join(__dirname, '..', '..', 'shipment', 'print-split.html'), HTML = {contentType: 'text/html; charset=utf-8'};
(async () => {
  const T = await open(), {ok, end} = checker(); const prints = [];
  await T.ctx.route('http://localhost:9999/**', r => r.fulfill({...HTML, body: fs.readFileSync(path.join(__dirname, '..', 'order-batcher.html'))}));
  await T.ctx.route('http://localhost:8080/**', r => { const u = r.request().url();
    if(u.includes('/print-split.html')) return r.fulfill({...HTML, body: fs.readFileSync(PS)});
    if(u.includes('/agent/ping')) return r.fulfill({json: {ok: true, version: 'test', sumatra: true}});
    if(u.includes('/agent/queue')) return r.fulfill({json: {status: 'Normal', offline: false, jobs: []}});
    if(u.includes('/agent/print')) prints.push(JSON.parse(r.request().postData()).path);
    return r.request().method() === 'POST' ? r.fulfill({json: {ok: true}}) : r.fulfill({status: 404, json: {error: '測試'}}); });
  const p = await T.ctx.newPage(); p.on('pageerror', e => T.errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:9999/order-batcher.html');
  const f = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'v236-')), '單.xlsx'), rows = [];
  const add = (n, sku) => rows.push(['PG' + (1000000 + n), '測試' + n, `0911${100000 + n}`, `台北市信義區測試路${n}號`, sku, '商品' + sku, 1]);
  for(let i = 0; i < 40; i++) add(i, 'SAME');                                       // 同組合 → 批次
  for(let i = 40; i < 170; i++){ add(i, 'A' + (i % 13)); add(i, 'B' + i); }          // 每張都不一樣 → 散單 130 單
  await p.setInputFiles('#file', book(f, [['單', [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], ...rows]]]));
  await p.waitForFunction(() => state.result && state.projectId); await p.waitForTimeout(800); await p.evaluate(() => { $('#maxKinds').value = ''; group(); });   // v2.49 這裡測單品批次
  const info = await p.evaluate(() => ({loose: state.result.loose.length, r: seedRounds().map(x => x.orders.length)}));
  ok('假資料：散單 130 單、分成好幾波', info.loose === 130 && info.r.length >= 3, JSON.stringify(info));
  // 模擬託運單：某張訂單兩件（多一張）
  await p.evaluate(async () => { const os = [...state.result.orders.values()].filter(o => o.seq != null).sort((a, b) => a.seq - b.seq), two = seedRounds()[1].orders[4].id; window.__two = two;
    window.__mk = async skip => { const L = os.filter(o => !skip.includes(o.id)).flatMap(o => o.id === two ? [o, o] : [o]), d = await PDFLib.PDFDocument.create(); L.forEach((o, i) => d.addPage([283, 283]).drawText(`HCT d${1000000000 + i}d`, {x: 20, y: 40, size: 10}));
      wbState.files = [{name: '假.pdf', bytes: await d.save()}]; wbState.labels = L.map((o, i) => ({fi: 0, page: i + 1, grid: false})); wbState.view = {groups: new Map([['新竹', L.map((o, i) => i)]]), res: L.map(o => ({o}))}; };
    window.__btn = document.createElement('button'); document.body.append(__btn); __btn.onclick = () => wbSendPrint(0, __btn); await __mk([]); });
  const send = async () => { const [q] = await Promise.all([p.waitForEvent('popup'), p.evaluate(() => __btn.click())]); q.on('pageerror', e => T.errs.push('PS ' + e.message)); q.on('dialog', d => { q.last = d.message(); d.accept(); });
    await q.waitForFunction(() => typeof PDF !== 'undefined' && PDF && BATCHES.length && !document.getElementById('btnStart').disabled, null, {timeout: 40000}); return q; };
  const plan = q => q.evaluate(() => BATCHES.map(B => ({label: B.label, n: B.count, of: B.of, nos: B.nos || null})));
  let q = await send(), P = await plan(q); const w = P.filter(x => x.nos);
  ok('批次在前、散單一波一批', P[0].nos === null && w.map(x => x.label).join() === info.r.map((_, i) => `散 第${i + 1}波`).join(), JSON.stringify(P.map(x => [x.label, x.n])));
  ok('分母是籃數；同一單第 2 張另外標', w.every((x, i) => x.of === info.r[i]) && w[1].n === info.r[1] + 1 && w[1].nos.slice(3, 7).join() === '4,5,5-2,6', w[1].nos.join());
  // 每張蓋的籃號＝播種頁那張單的籃號
  const good = async () => p.evaluate(nosAll => { const rs = seedRounds(), at = new Map(rs.flatMap(r => r.orders.map(o => [o.id, [r.no, o.slot]]))); return Object.entries(state.cx.prn).filter(([, x]) => x[4]).every(([id, x]) => at.get(id) && x[0] === `散 第${at.get(id)[0]}波` && parseInt(x[1]) === at.get(id)[1]); });
  ok('籃號和播種任務一致', await good());
  await q.selectOption('#rgFrom', String(P.findIndex(x => x.label === '散 第2波') + 1)); await q.waitForTimeout(200);
  const st = await q.evaluate(() => { const B = BATCHES.find(x => x.label === '散 第2波'); return [stampTxt(B, 5), stampTxt(B, 6), lastTxt(B)]; });
  ok('蓋號「散 第2波 5/50」', st[0] === `散 第2波 5/${info.r[1]}` && st[1] === `散 第2波 5-2/${info.r[1]}`, st.join());
  if(process.argv[2]){ await q.setViewportSize({width: 1100, height: 900}); await q.locator('#previews canvas').nth(3).waitFor(); await q.locator('#previews').screenshot({path: process.argv[2]}); }
  await q.click('#btnStart'); await q.waitForFunction(() => /第2波 已送完/.test(document.getElementById('runMsg').innerText), null, {timeout: 60000}); await q.waitForTimeout(3000);
  ok('印完一波就停，按鈕接第 3 波', prints.length === Math.ceil((info.r[1] + 1) / 40) && /第3波/.test(await q.innerText('#btnNext')), prints.join('\n') + (await q.innerText('#btnNext')));
  await q.selectOption('#rpBatch', String(P.findIndex(x => x.label === '散 第2波') + 1)); await q.fill('#rpFrom', '5'); await q.fill('#rpTo', '6'); await q.click('#btnReprint'); await q.waitForFunction(() => /重印 已送完/.test(document.getElementById('runMsg').innerText), null, {timeout: 30000});
  ok('重印填籃號：5～6 號籃＝3 張', /5–6 號籃（共 3 張）/.test(q.last), q.last); await q.close();
  // 發布後取消一張：其他人的籃號不能往前移
  const r2 = await p.evaluate(() => { const rs = seedRounds(), pr = pubRange(); wbState.labels = []; wbState.files = []; createLock('測試'); group(); state.published = [{taskId: 'T', at: 1, name: '任務', from: pr.from, to: pr.to, n: pr.n, round: 0, waves: rs.map(r => r.orders.map(o => o.id))}];
    const gone = rs[0].orders[2].id, one = rs[0].orders[9].id; state.result.loose = state.result.loose.filter(o => o.id !== gone); const now = seedRounds()[0].orders.find(o => o.id === one); const W = wbWaves();
    window.__gone = gone; return {now: now && now.slot, w: W.get(one)}; });
  ok('取消後重算會跑掉，但蓋號仍是發布時的 10 號籃', r2.now === 9 && r2.w.slot === 10 && r2.w.no === 1, JSON.stringify(r2));
  await p.evaluate(() => __mk([__gone])); q = await send(); P = await plan(q); const w1 = P.find(x => x.label === '散 第1波');
  ok('那一籃的號碼空著，不重編', !w1.nos.includes('3') && w1.nos.includes('4') && w1.of === info.r[0] && w1.n === info.r[0] - 1, w1.nos.join()); await q.close();
  // 換商品後從批次移來散單的 → 單獨撿，放最後
  const r3 = await p.evaluate(() => { const g = state.result.groupList[0].subList[0], o = g.orders.shift(); state.result.loose.push(o); const L = wbState.labels.map((_, i) => ({i, o: wbState.view.res[i].o})), r = wbPrintPlan(L); return r.batches.map(b => [b.label, b.n, !!b.nos]).slice(-1)[0]; });
  ok('不在播種波次的單標「單獨撿」排最後', r3[0] === '散 單獨撿' && r3[1] === 1 && !r3[2], JSON.stringify(r3));
  // v2.43 第 4 輪：蓋號帶「4-散」，批次代號同一套輪次；換算不影響籃號
  const r4 = await p.evaluate(() => { const L = wbState.labels.map((_, i) => ({i, o: wbState.view.res[i].o})); $('#round').value = 4; const a = wbPrintPlan(L).batches.map(b => b.label), b = [...new Set(wbSegLabels().values())]; $('#round').value = 1;
    const id = state.result.loose[0].id, R = state.rounds, on = mrOn; let m = ''; try{ state.rounds = {v: 1, list: [{no: 1, lock: {map: {}}}, {no: 4, lock: {map: {[id]: {}}}}]}; m = mrPrefix(id); }finally{ state.rounds = R; } return {a, b, m}; });
  ok('第 4 輪蓋「4-散 第1波」', r4.a.includes('4-散 第1波') && r4.a.includes('4-散 單獨撿') && r4.b.some(x => /^4-散(單|\d)/.test(x)) && r4.m === '4-', JSON.stringify(r4));
  // 舊版發布（沒記波次）、之後單數變了 → 不蓋波次
  ok('舊版發布又改過單：不敢蓋波次，照舊蓋散單', await p.evaluate(() => { delete state.published[0].waves; const L = wbState.labels.map((_, i) => ({i, o: wbState.view.res[i].o})), r = wbPrintPlan(L); return !r.waves && r.batches.some(b => /^散/.test(b.label)); }));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
