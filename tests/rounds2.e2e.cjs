// 分輪出貨第二批（v2.00）：共用到貨表、換訂單檔提醒、合併出庫單、分箱接續。執行：node rounds2.e2e.cjs
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rounds2-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], NM = {A: '（1）上衣-M', B: '（2）上衣-L'};
const row = (id, i, its, x = {}) => its.map(([k, q]) => [id, x.name || `測試${i}`, x.phone || `0912${String(i).padStart(6, '0')}`, x.addr || `台北市測試路${i}號`, `SKU-${k}`, NM[k], q]);
const PH = ['採購單編號', '庫存SKU', '已收貨'];
const po = (f, q, no = 'PO-1') => book(path.join(TMP, f), [['W', [PH, [no, '', ''], ...Object.entries(q).map(([k, v]) => ['', 'SKU-' + k, String(v)])]]]);
const A = []; for(let i = 1; i <= 30; i++) A.push(row('SHIP' + String(i).padStart(6, '0'), i, i <= 20 ? [['A', 1]] : [['A', 1], ['B', 1]]));   // 寄送：A30 B10
const B = []; for(let i = 1; i <= 24; i++) B.push(row('PICK' + String(i).padStart(6, '0'), 100 + i, [['A', 1]], i === 3 || i === 24 ? {phone: '0988000111', name: '同一人'} : {}));   // 現場領取：A24
const file = (n, os) => book(path.join(TMP, n), [['訂單', [H, ...os.flat()]]]);
(async () => {
  const T = await open(), {ok, end} = checker(); let a = await T.ob(); const w = (p, ms) => p.waitForTimeout(ms);
  const start = async (p, f) => { await p.setInputFiles('#file', f); await w(p, 1500); await p.evaluate(() => document.querySelector('#vendorYes') && document.querySelector('#vendorYes').click()); await p.evaluate(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; $('#threshold').value = 5; $('#maxKinds').value = ''; $('#sgChunk').value = 5; const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); }); };
  const imp = async (p, f, go = true) => { await p.evaluate(() => { activeTab = 'arr'; group(); }); await p.setInputFiles('#mrPoFile', f); await p.waitForSelector('#mrDraft'); if(go){ await p.click('#mrDraftOk'); await w(p, 350); } };
  const lock = async p => { await p.evaluate(() => $('#lockNow').click()); await w(p, 150); };
  const dl = async (p, sel) => { const got = [], h = d => got.push(d); p.on('download', h); await p.evaluate(s => document.querySelector(s).click(), sel); for(let i = 0; i < 40 && !got.length; i++) await w(p, 100); await w(p, 250); p.off('download', h);
    const out = []; for(const d of got){ const f = path.join(TMP, Date.now() + '_' + d.suggestedFilename()); await d.saveAs(f); out.push({name: d.suggestedFilename(), f}); } return out; };
  const rowsOf = f => { const wb = XLSX.readFile(f); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''}); };
  const focus = async p => { await p.evaluate(() => mrRefresh()); await w(p, 150); };
  const reopen = async () => { await a.reload(); await w(a, 1500); };
  const R = p => p.evaluate(() => Object.fromEntries(mrRows().map(r => [r.k, r])));

  // ---- 寄送第 1 輪 ----
  await start(a, file('寄送.xlsx', A)); ok('沒有別的分輪專案：不顯示共用選單', await a.locator('#mrShareSel').count() === 0);
  await imp(a, po('p1.xlsx', {A: 12, B: 0})); await lock(a); await w(a, 900);
  ok('寄送第 1 輪 12 單', await a.evaluate(() => Object.keys(state.rounds.list[0].lock.map).length === 12 && state.rounds.sum.used['SKU-A'] === 12 && state.rounds.sum.need['SKU-A'] === 18));
  const aid = await a.evaluate(() => state.projectId);
  // ---- 現場領取接上共用表（另一個分頁）----
  const b = await T.ob(); await w(b, 900); await start(b, file('現場領取.xlsx', B)); await w(b, 900); await b.evaluate(() => { activeTab = 'arr'; group(); });
  b.notes.length = 0; await b.selectOption('#mrShareSel', aid); await w(b, 600);
  let r = await R(b);
  ok('接上後：到貨數帶過來、寄送配掉的和還要的都先扣', /優先/.test(b.notes.join()) && r['SKU-A'].cum === 12 && r['SKU-A'].pu === 12 && r['SKU-A'].pk === 18 && await b.evaluate(() => state.result.held.length === 24), JSON.stringify(r));
  ok('畫面有「另一個專案」欄、說明誰優先', /已配 12[\s\S]*還要 18（先保留）/.test(await b.locator('#mrWrap').innerText()) && /寄送[\s\S]*優先/.test(await b.locator('.mrshare').innerText()));
  // ---- 現場領取這邊匯入採購單，寄送也更新 ----
  await imp(b, po('p1b.xlsx', {A: 35, B: 0})); r = await R(b);
  ok('到 35：寄送還要 18 先留著，現場領取只拿 5', r['SKU-A'].left === 5 && await b.evaluate(() => state.result.orders.size - state.result.held.length === 5), JSON.stringify(r));
  a.notes.length = 0; await focus(a);
  ok('寄送那邊自動變成 35、有提示', (await R(a))['SKU-A'].cum === 35 && /更新了到貨數/.test(a.notes.join()) && await a.evaluate(() => mrReady === 8));
  ok('寄送看得到對方還要 24，但不會先保留給對方', await a.evaluate(() => { const r = mrRows().find(r => r.k === 'SKU-A'); return r.pn === 24 && r.pk === 0 && r.left === 23; }));
  // ---- 取消保留 ----
  await b.evaluate(() => { activeTab = 'arr'; group(); }); await b.click('#mrKeep'); await w(b, 100);
  ok('取消保留：現場領取可以拿 23', await b.evaluate(() => state.result.orders.size - state.result.held.length === 23)); await b.click('#mrKeep'); await w(b, 100);
  await lock(b); await w(b, 900); await focus(a);
  ok('現場領取鎖 5 單，寄送的可用少 5', (await R(a))['SKU-A'].left === 18 && (await R(a))['SKU-A'].pu === 5);
  // ---- 兩邊同時改：採購單還沒套用時對方先改了 ----
  await imp(b, po('p1c.xlsx', {A: 36}), false); await w(a, 50); await imp(a, po('p1d.xlsx', {A: 40, B: 4})); b.notes.length = 0; await b.click('#mrDraftOk'); await w(b, 400);
  ok('對方先更新：這份不會蓋掉，請重新匯入', /重新匯入/.test(b.notes.join()) && (await R(b))['SKU-A'].cum === 40 && await b.evaluate(() => !mrDraft), JSON.stringify([b.notes, (await R(b))['SKU-A'].cum, await b.evaluate(() => !!mrDraft)]));
  // ---- 寄送第 2 輪 ----
  await a.click('#mrNext'); await w(a, 200); await lock(a); await w(a, 900);
  const n2 = await a.evaluate(() => Object.keys(state.rounds.list[1].lock.map).length); ok('寄送第 2 輪 12 單（B 只到 4）', n2 === 12, n2);
  // ---- 全部：合併出庫單 ----
  let f = await dl(a, '#dlSg'); ok('先在第 2 輪下載一次', f.length === 1);
  await a.click('[data-mrv="-1"]'); await w(a, 200);
  ok('全部：兩輪一起看、單序不變', await a.evaluate(() => { const L = lockAll(); return [...state.result.orders.values()].filter(o => !o.held).length === 24 && [...state.result.orders.values()].every(o => o.held || o.seq === L[o.id].seq); }));
  a.notes.length = 0; f = await dl(a, '#dlHct'); ok('全部不能下載新竹上傳檔', !f.length && /一輪一輪/.test(a.notes.join()));
  a.notes.length = 0; await a.evaluate(() => $('#pubSeed').click()); ok('全部不能發布播種', /一輪一輪/.test(a.notes.join()));
  a.notes.length = 0; await a.evaluate(() => $('#lockClear').click()); ok('全部不能解除鎖定', /一輪一輪/.test(a.notes.join()) && await a.evaluate(() => Object.keys(lockAll()).length === 24));
  a.notes.length = 0; f = await dl(a, '#dlSg'); let rs = rowsOf(f[0].f);
  ok('合併出庫單：一個檔、只放第 1 輪還沒下載過的', f.length === 1 && /全部輪次/.test(f[0].name) && /xlsx$/.test(f[0].name) && new Set(rs.slice(1).map(x => x[rs[0].indexOf('訂單編號')])).size === 12 && /還有 6 張沒有排進/.test(a.notes.join()), f.map(x => x.name) + ' ' + rs.length);
  f = await dl(a, '#dlSg'); rs = rowsOf(f[0].f); ok('都下載過：再按是重新下載全部 24 單', new Set(rs.slice(1).map(x => x[rs[0].indexOf('訂單編號')])).size === 24);
  await w(a, 900); await reopen(); ok('停在「全部」重新整理也正常', await a.evaluate(() => state.rounds.v === -1 && [...state.result.orders.values()].filter(o => !o.held).length === 24 && state.rounds.list.every(r => Object.keys(r.lock.map).length === 12)));
  await a.click('[data-mrv="0"]'); await w(a, 150); ok('回第 1 輪正常', await a.evaluate(() => state.result.orders.size - state.result.held.length === 12 && $('#seqStart').value === '1' && Object.keys(state.seqLock.map).length === 12));
  // ---- 換訂單檔：退票、改地址、部分退、新增 ----
  const L = await a.evaluate(() => Object.entries(lockAll()).map(([id, e]) => [id, e.seq, e.it.length])), one = L.filter(x => x[2] === 1), two = L.find(x => x[2] === 2);
  const [gone1, gone2, addr] = one.slice(0, 3).map(x => x[0]);
  const A2 = A.filter(o => ![gone1, gone2].includes(o[0][0])).map(o => o[0][0] === addr ? o.map(x => [...x.slice(0, 3), '高雄市新地址9號', ...x.slice(4)]) : o[0][0] === two[0] ? [o[0]] : o); A2.push(row('SHIP000099', 99, [['A', 1]]));
  const u0 = (await R(a))['SKU-A'].used; await a.setInputFiles('#replaceFile', file('寄送新版.xlsx', A2)); await w(a, 1800);
  ok('換檔後上方紅字提醒 4 單', /4 單退票或改了資料/.test(await a.locator('#mrChgTop').innerText().catch(() => '')), await a.evaluate(() => JSON.stringify(mrChgNow)));
  await a.evaluate(() => { activeTab = 'arr'; group(); }); const t = await a.locator('#mrChg').innerText();
  ok('列出退票、新舊地址、新舊商品', /退票／取消/.test(t) && /台北市測試路\d+號 → 高雄市新地址9號/.test(t) && /商品：.*上衣-L×1 → .*上衣-M×1/.test(t), t);
  ok('還沒處理前，用掉的貨不變', (await R(a))['SKU-A'].used === u0);
  const pick = async ids => { for(const id of ids) await a.check(`[data-mrchg="${id}"]`); };
  await pick([gone1]); a.notes.length = 0; await a.click('#mrChgPull'); await w(a, 200);
  ok('退票沒寄：退回後貨放回去、提醒剩 3 單', (await R(a))['SKU-A'].used === u0 - 1 && await a.evaluate(() => mrChgNow.length === 3) && /抽出來/.test(a.notes.join()));
  await pick([gone2, addr, two[0]]); a.notes.length = 0; await a.click('#mrChgOk'); await w(a, 900);
  ok('處理好了：不再提醒；退票已寄的貨仍算用掉', await a.evaluate(() => mrChgNow.length === 0) && (await R(a))['SKU-A'].used === u0 - 1 && /庫存要自己/.test(a.notes.join()));
  ok('部分退的：B 的用量跟著少 1', (await R(a))['SKU-B'].used === 3, JSON.stringify((await R(a))['SKU-B']));
  await reopen(); ok('重新整理後也不再提醒，新增的單在待貨', await a.evaluate(() => mrChgNow.length === 0 && state.parsed.orders.get('SHIP000099').held));
  // ---- 分箱 ----
  await focus(b); await b.evaluate(() => { $('#boxSize').value = 4; const c = $('#boxOn'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); group(); });
  ok('分輪可以開分箱；第 1 輪 5 單＝第 1～2 箱、不寫總箱數', await b.evaluate(() => boxOn() && state.result.boxes.map(x => x.no).join() === '1,2' && state.result.boxes[1].orders.every(o => o.box === '第 2 箱')));
  b.notes.length = 0; f = await dl(b, '#dlBox'); ok('分輪時清單要到「全部」下載', !f.length && /全部/.test(b.notes.join()));
  f = await dl(b, '#dlBoxLabel'); ok('標籤可以一輪一輪下載', f.length === 1 && /5張_單序1-5/.test(f[0].name), f.map(x => x.name).join());
  ok('鎖定後每箱幾單不能改', await b.locator('#boxSize').isDisabled());
  ok('同購買人還沒排的也算進包數', await b.evaluate(() => { const o = [...state.result.orders.values()].filter(o => !o.held).find(o => o.name === '同一人'); return !o || (o.sameBuyer.length + o.buyerWait === 1 && /還沒裝箱/.test(sameBuyerShort(o))); }));
  await imp(b, po('p2.xlsx', {A: 60, B: 10})); await b.click('#mrNext'); await w(b, 200);
  ok('第 2 輪從新的一箱（第 3 箱、單序 9）開始，寫出 6～8 是空號（v2.50）', await b.evaluate(() => state.result.boxes[0].no === 3 && state.result.boxes[0].orders.length === 4 && state.result.boxes[0].orders[0].seq === 9 && mrGaps() === '6～8' && state.result.orders.size - state.result.held.length === 19), await b.evaluate(() => JSON.stringify(state.result.boxes.map(x => [x.no, x.orders.length])) + state.result.held.length));
  ok('同購買人跨輪寫得出箱號', await b.evaluate(() => { const os = [...state.parsed.orders.values()].filter(o => o.name === '同一人'); const o = os.find(o => state.result.boxes.some(x => x.orders.includes(o))); return o && o.sameBuyer.length === 1 && o.sameBuyer[0].boxNo === Math.floor((o.sameBuyer[0].seq - 1) / 4) + 1; }));
  await lock(b); await b.click('[data-mrv="-1"]'); await w(b, 150);
  f = await dl(b, '#dlBox'); rs = rowsOf(f[0].f); const bi = rs[0].indexOf('箱號');
  ok('全部：清單 24 單、共 7 箱、箱號照單序', rs.length === 25 && rs.slice(1).every((x, i) => +x[0] === (i < 5 ? i + 1 : i + 4) && +x[bi] === Math.floor((+x[0] - 1) / 4) + 1 && x.join().includes('共 7 箱')), JSON.stringify(rs.slice(0, 3)));
  f = await dl(b, '#dlBoxMark'); ok('全部：麥頭 7 箱', /麥頭_7箱/.test(f[0] && f[0].name));
  b.notes.length = 0; await b.evaluate(async () => { const x = saveProjectNow(); state.rounds.arr['SKU-A'] = {...state.rounds.arr['SKU-A'], man: 1}; state.sgOut = {...state.sgOut, t1: 1}; await x; await saveProjectNow(); delete state.sgOut.t1; await saveProjectNow(); });
  ok('存檔途中又改資料：不會誤判成別的分頁改過', !/另一個分頁/.test(b.notes.join()) && await b.evaluate(async () => mrSig(await dbGet(state.projectId)) === mrSig(collectProject())));
  // ---- 短少：兩邊加起來算 ----
  await w(b, 900); await focus(a); const ra = (await R(a))['SKU-A']; await a.evaluate(() => { activeTab = 'arr'; group(); }); await a.fill('.mrin[data-k="SKU-A"]', String(ra.used + ra.pu - 1)); await a.click('#mrSave'); await w(a, 400); await focus(b);
  ok('少 1 件：兩邊都紅字', await a.evaluate(() => mrOver().get('SKU-A') === 1) && await b.evaluate(() => mrOver().get('SKU-A') === 1));
  await a.evaluate(() => { activeTab = 'arr'; group(); }); await a.click('#mrPullGo'); await w(a, 900); await focus(b); ok('寄送退 1 單後兩邊都解除', await a.evaluate(() => !mrOver().size) && await b.evaluate(() => !mrOver().size));
  // ---- 刪掉寄送專案：用掉的數量還在 ----
  const used = (await R(a))['SKU-A'].used; await a.evaluate(() => $('#projDelete').click()); await w(a, 1500); await focus(b); r = await R(b);
  ok('寄送專案刪掉：它配掉的仍算用掉、不再保留', r['SKU-A'].pu === used && r['SKU-A'].pk === 0 && await b.evaluate(() => { activeTab = 'arr'; group(); return /已經刪掉/.test(document.querySelector('.mrshare').innerText); }), JSON.stringify(r['SKU-A']));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
