// v2.30 客人要改單：貼訊息、改收件資料、取消、已交物流、換尺寸登記、舊託運單不輸出、先別寄、送換補貨。全部假資料。執行：node v230.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const {PDFDocument} = require('pdf-lib');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v230-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const NM = {M: '（1）外套-M', L: '（2）外套-L', C: '（3）帽子'}, id = i => `26120000${String(i).padStart(4, '0')}`;
const row = (i, k, addr) => [id(i), `測試${'甲乙丙丁戊己庚辛壬癸'[i % 10]}${i}`, `09120000${String(i).padStart(2, '0')}`, addr || `台北市測試路${i}號`, `SKU-${k}`, NM[k], 1];
const rows = Array.from({length: 12}, (_, i) => row(i + 1, i < 8 ? 'M' : i < 10 ? 'L' : 'C'));
const xl = (f, r) => book(path.join(TMP, f), [['訂單', [H, ...r]]]);
async function labels(f, list){ const d = await PDFDocument.create(); d.registerFontkit && 0; for(const t of list) d.addPage([283, 283]).drawText(t, {x: 10, y: 100, size: 10}); fs.writeFileSync(path.join(TMP, f), await d.save()); return path.join(TMP, f); }
(async () => {
  const T = await open(), {ok, end} = checker(); let p = await T.ob(); const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  const paste = async t => { if(!await ev(() => $('#cxDlg').open)) await p.click('#cxGo'); await p.fill('#cxText', t); await p.click('#cxRead'); await wait(150); };
  const close = () => p.click('#cxClose'), cx = () => ev(() => JSON.parse(JSON.stringify(state.cx)));
  ok('沒有專案時按鈕不能按', await p.locator('#cxGo').isDisabled());
  await p.setInputFiles('#file', xl('大專案.xlsx', rows)); await wait(1500);
  await ev(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; $('#threshold').value = 5; $('#maxKinds').value = ''; const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true}));
    state.rounds.arr = {'SKU-M': {q: 8}, 'SKU-L': {q: 1}, 'SKU-C': {q: 1}}; group(); });
  // ---- 還沒排進任何一輪 ----
  await paste(`你好，這筆要改地址\n訂單編號：${id(12)}\n姓名：王別人\n電話：0912000012\n新地址：261宜蘭縣頭城鎮測試東路5巷\n2-2號四樓`);
  ok('折成兩行的地址接起來', await p.locator('[data-cxv="0"][data-f="addr"]').inputValue() === '261宜蘭縣頭城鎮測試東路5巷2-2號四樓', await p.locator('#cxList').innerText());
  ok('名字不同會警告', /姓名跟訂單不一樣/.test(await p.locator('#cxList').innerText())); await p.click('[data-cxdo="0"]'); await wait(200);
  ok('還沒排單：直接改好、沒有待處理', await ev(i => state.parsed.orders.get(i).addr.startsWith('261宜蘭') && !cxOpen().length, id(12)));
  ok('回覆文字有編號和結果、沒有地址電話', await ev(i => { const t = $('#cxReply').value; return t.includes(i) && /已改成新的收件資料/.test(t) && !/宜蘭|09\d{8}/.test(t); }, id(12)));
  await close();
  await ev(() => { $('#lockNow').click(); }); await wait(300);
  const L0 = await ev(() => Object.fromEntries(Object.entries(lockAll()).map(([k, e]) => [k, e.seq]))); ok('第 1 輪鎖定 10 單', Object.keys(L0).length === 10, JSON.stringify(L0));
  await ev(() => { const g = {}; Object.keys(lockAll()).forEach(i => { g[i] = hctSig(state.parsed.orders.get(i)); }); state.hctGot = g; scheduleSave(); group(); });
  // ---- 已排單：改地址 ----
  await paste(`訂單編號：${id(3)}\n新地址：台中市假的路99號`); ok('顯示輪次單序', new RegExp(`第 1 輪・單序 ${L0[id(3)]}`).test(await p.locator('#cxList').innerText()));
  await p.click('[data-cxdo="0"]'); ok('沒選包裹在哪：擋下', /請先選包裹/.test(await p.locator('#cxe0').innerText()));
  await p.check('[data-cxw="0"][value="wh"]'); await p.click('[data-cxdo="0"]'); await wait(300); await close();
  ok('改好、單序不變、列待處理兩步、電話檢查會提醒補印', await ev(([i, s]) => state.parsed.orders.get(i).addr === '台中市假的路99號' && lockAll()[i].seq === s && cxOpen().length === 1 && cxOpen()[0].steps.length === 2 && hctStale(state.parsed.orders.get(i)), [id(3), L0[id(3)]]));
  // ---- 取消 ----
  p.notes.length = 0; await paste(`訂單編號：${id(4)} \n客人要取消訂單`); await p.check('[data-cxw="0"][value="wh"]'); await p.click('[data-cxdo="0"]'); await wait(400); await close();
  ok('取消：先確認、不出貨、單序空著、數量放回', /確定取消/.test(p.notes.join()) && await ev(i => !lockAll()[i] && !state.parsed.orders.has(i) && mrLeft('SKU-M') === 1, id(4)));
  const seqs = await ev(() => Object.values(lockAll()).map(e => e.seq).sort((a, b) => a - b).join()); ok('其他單序不變', seqs === Object.entries(L0).filter(([k]) => k !== id(4)).map(x => x[1]).sort((a, b) => a - b).join(), seqs);
  // ---- 重新整理 ----
  await wait(900); await p.reload(); await wait(1500);
  ok('重新整理後修改、取消、待處理都在', await ev(([a, b, c]) => state.parsed.orders.get(a).addr === '台中市假的路99號' && !state.parsed.orders.has(b) && state.parsed.orders.get(c).addr.startsWith('261') && cxOpen().length === 2, [id(3), id(4), id(12)]));
  // ---- 託運單：舊的不輸出、夾先別寄 ----
  const en = await ev(() => Object.keys(lockAll()).concat(Object.keys(state.cx.cancel))); await ev(() => { activeTab = 'wb'; group(); });
  await p.setInputFiles('#wbFile', await labels('舊.pdf', en.map(i => `${i} HCT OLD`))); await p.waitForFunction(n => !wbState.busy && wbState.labels.length === n, en.length); await wait(300);
  await ev(([a]) => { wbState.labels.forEach(l => { if(l.hay.includes(a)) l.hay += ' 台北市測試路3號'; }); wbRefresh(); }, [id(3)]);   // 假 PDF 沒有中文字型：補上文字層會讀到的地址
  const R = await ev(() => { const r = wbResolve(); return {old: r.oldL.map(x => x.id + x.how), n: [...r.groups.values()].flat().length, miss: r.missing.length}; });
  ok('舊地址和取消的 2 張不輸出', R.old.length === 2 && R.n === 8, JSON.stringify(R));
  const dl = async () => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-wbdl="0"]')]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); await wait(300); return [f, (await PDFDocument.load(fs.readFileSync(f)))]; };
  let [f, d] = await dl(); ok('夾 2 張先別寄，總張數跟原本一樣', d.getPageCount() === 10 && /含先別寄2張/.test(f), f + d.getPageCount());
  ok('先別寄跟宅配託運單一樣是 10×10', d.getPages().every(g => Math.abs(g.getWidth() - g.getHeight()) < 2)); fs.copyFileSync(f, path.join(TMP, '..', 'v230-sticker.pdf'));
  ok('記住每張在哪一批第幾張', await ev(() => Object.keys(state.cx.prn).length === 8 && Object.values(state.cx.prn).every(x => x[0] && x[1] >= 1 && x[2] >= x[1])));
  await p.setInputFiles('#wbFile', await labels('新.pdf', [`${id(3)} HCT NEW`])); await p.waitForFunction(n => !wbState.busy && wbState.labels.length === n, en.length + 1); await wait(300);
  await ev(a => { wbState.labels.at(-1).hay += ' 台中市假的路99號'; wbRefresh(); }, id(3)); [f, d] = await dl();
  ok('加入新託運單：只印新的，剩 1 張先別寄', /含先別寄1張/.test(f) && d.getPageCount() === 10 && await ev(() => !wbResolve().multi.length), f + d.getPageCount());
  // ---- 已印：抽第幾張 ----
  await paste(`訂單編號：${id(5)}\n姓名：測試己5\n新電話：0922333444`); await p.check('[data-cxw="0"][value="wh"]'); await p.click('[data-cxdo="0"]'); await wait(300); await close();
  ok('已下載過的寫明批次和第幾張', await ev(i => { const t = cxOpen().find(t => t.oid === i); return /批次 .+ 的第 \d+ 張（共 \d+ 張）/.test(t.steps[0].t); }, id(5)) && await ev(i => state.parsed.orders.get(i).phone === '0922333444', id(5)));
  // ---- 提醒 ----
  await ev(() => { __r = null; cxGate('送去列印').then(v => { __r = v; }); }); ok('送印前提醒還有幾筆', await ev(() => $('#askDlg').open && /3 筆/.test($('#askTitle').textContent))); await p.click('#askNo'); ok('先去處理＝不繼續', await ev(() => __r === false));
  while(await p.locator('#cxTodo input[type=checkbox]:not(:checked)').count()) await p.locator('#cxTodo input[type=checkbox]:not(:checked)').first().click();
  ok('全部打勾後清單收起、不再提醒補印', await ev(async i => !cxOpen().length && !$('#cxTodo') && !hctStale(state.parsed.orders.get(i)) && await cxGate('送去列印'), id(3)));
  // ---- 換訂單檔 ----
  await wait(700); await p.setInputFiles('#replaceFile', xl('新版.xlsx', rows.map(r => r[0] === id(12) ? row(12, 'C', '高雄市又改路1號') : r))); await wait(1500);
  ok('換檔後修改保留，取消的不會回來', await ev(([a, b]) => state.parsed.orders.get(a).addr === '台中市假的路99號' && !state.parsed.orders.has(b), [id(3), id(4)]));
  ok('新檔內容又不同：問要用哪個', await p.locator('[data-cxask]').count() === 2, await p.locator('#cxBox').innerText()); await p.click('[data-cxask="0"][data-v="file"]'); await wait(200);
  ok('選新訂單檔的', await ev(i => state.parsed.orders.get(i).addr === '高雄市又改路1號' && !state.cx.fix[i], id(12)));
  // ---- 已交物流＋換尺寸 ----
  p.notes.length = 0; await p.click('[data-cxship="0"]'); ok('標記已交物流', (await cx()).ship[1] > 0 && /都已經交給物流/.test(p.notes.join()));
  await paste(`${id(1)} 換尺寸運費買家自付\n訂單編號：${id(1)}\n姓名：測試乙1\n需求：（1）外套-M  M更換L\n\n更換尺寸 (客人自付)\n訂單編號：${id(2)}\n姓名：測試丙2\n需求：（1）外套-M M 換 L`);
  ok('兩筆都認出收回、換成、客人付', await ev(() => cxRows.length === 2 && cxRows.every(x => x.kind === 'swap' && /-M$/.test(x.from) && /-L$/.test(x.to) && x.pay === 'cust')), JSON.stringify(await ev(() => cxRows.map(x => [x.id, x.kind, x.from, x.to, x.pay]))));
  await p.click('[data-cxdo="0"]'); await wait(200); await p.click('[data-cxdo="1"]'); await wait(200);
  ok('沒貨：登記等補貨，回覆不承諾', await ev(() => cxOpen().length === 2 && !state.cx.hold.length && /補貨後再安排/.test($('#cxReply').value))); await close();
  ok('沒貨時沒有保留按鈕、不能送換補貨', await p.locator('[data-cxhold]').count() === 0 && await p.locator('[data-cxsend]').first().isDisabled());
  await ev(() => { state.rounds.arr['SKU-L'] = {q: 3}; group(); });   // 訂單要 2、到 3：只多 1
  ok('補貨多 1 件：兩筆都可按', await p.locator('[data-cxhold]').count() === 2); await p.locator('[data-cxhold]').first().click(); await wait(200);
  ok('先登記的保留後，另一筆又變等補貨、還沒出的單仍然夠', await p.locator('[data-cxhold]').count() === 0 && await ev(() => state.cx.hold.length === 1 && mrLeft('SKU-L') === 1 && mrReady === 1), String(await ev(() => [mrLeft('SKU-L'), mrReady])));
  ok('運費沒確認不能送', await p.locator('[data-cxsend="0"]').isDisabled()); await p.locator('#cxTodo .ordcard').first().locator('input[type=checkbox]:not(:disabled)').check(); await wait(100);
  await p.locator('[data-cxsend="0"]').click(); await wait(400);
  await paste(`訂單編號：${id(6)}\n新地址：嘉義市假路6號`); ok('已交物流的按鈕改成送換補貨', /送到換補貨/.test(await p.locator('[data-cxdo="0"]').innerText())); await p.click('[data-cxdo="0"]'); await wait(300);
  await paste(`訂單編號：${id(7)}\n取消`); await p.click('[data-cxdo="0"]'); await wait(300); await close();
  ok('已交物流：原訂單資料不動', await ev(([a, b]) => state.parsed.orders.get(a).addr === '台北市測試路6號' && !!lockAll()[b], [id(6), id(7)]));
  const a = await T.as(), C = await a.evaluate(() => DB.cases.map(c => ({n: c.orderNo, ty: c.type, l: c.typeLabel, r: c.request, ad: c.newAddress, k: c.tasks.map(t => [t.kind, t.contents, t.retContents, t.address])})));
  const c1 = C.find(c => c.n === id(1)); ok('換補貨收到來回件：寄出、收回、運費都有', C.length === 3 && c1.ty === '換貨' && c1.k[0][0] === '來回件' && /L×1/.test(c1.k[0][1]) && /M×1/.test(c1.k[0][2]) && /客人付/.test(c1.r), JSON.stringify(C));
  ok('改地址、取消變成通知站所', C.filter(c => c.k[0][0] === '通知站所').length === 2 && C.some(c => c.ad === '嘉義市假路6號') && C.some(c => /取消/.test(c.l)));
  await a.reload(); await a.waitForTimeout(600); ok('重新整理不會重複建案', await a.evaluate(() => DB.cases.length) === 3);
  await p.setViewportSize({width: 390, height: 800}); await paste(`訂單編號：${id(8)}\n新地址：手機路1號`); ok('手機寬度不超出', await ev(() => $('#cxDlg').scrollWidth <= $('#cxDlg').clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1)); await p.screenshot({path: path.join(TMP, '..', 'v230-m.png')}); await close();
  await p.setViewportSize({width: 1400, height: 900}); await p.locator('#cxBox').scrollIntoViewIfNeeded(); await p.screenshot({path: path.join(TMP, '..', 'v230-d.png')});
  await paste(`訂單編號：${id(6)}\n新地址：嘉義市假路6號`); ok('同一則又貼一次：提醒已經送過', /已經登記過「改地址.*已送換補貨/.test(await p.locator('#cxList').innerText()));
  await paste(`訂單編號：${id(8)}\n新地址：新竹市換新路8號\n需求：M換L`); ok('又改地址又換尺寸：拆成兩件', await ev(() => cxRows.map(x => x.kind).join() === 'addr,swap'));
  await paste(`訂單編號：${id(8)}\n新地址：新竹市換新路8號\n備註：請不要取消，只改地址`); ok('寫「不要取消」不會當成取消', await ev(() => cxRows.map(x => x.kind).join() === 'addr'));
  await ev(i => { const o = state.parsed.orders.get(i); o.items.set([...o.items.keys()][0], 2); }, id(8)); await paste(`訂單編號：${id(8)}\n需求：M換L`); await p.selectOption('[data-cxq="0"]', '2'); ok('買 2 件可以選換幾件', await ev(() => cxRows[0].q === 2));
  await paste(`訂單編號：999999999999\n取消`); await p.waitForFunction(() => /都找不到/.test(document.querySelector('#cxList').innerText), null, {timeout: 15000}).catch(() => {}); ok('找不到的訂單說明', /都找不到/.test(await p.locator('#cxList').innerText())); await close();
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
