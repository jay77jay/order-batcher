// v2.31 客人要改單第二批：還沒寄出的換尺寸（有貨、沒貨、未鎖定）、播種頁改內容、只交了一部分、收回加回。全部假資料、假 Firestore。執行：node v231.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const {PDFDocument} = require('pdf-lib');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v231-')), H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const NM = {M: '（1）外套-M', L: '（2）外套-L', C: '（3）帽子'}, id = i => `26120000${String(i).padStart(4, '0')}`;
const rows = [], add = (i, ...ks) => ks.forEach(([k, q]) => rows.push([id(i), `測試${i}`, `09120000${String(i).padStart(2, '0')}`, `台北市測試路${i}號`, `SKU-${k}`, NM[k], q]));
for(let i = 1; i <= 8; i++) add(i, ['M', 1]); add(9, ['M', 2], ['C', 1]); add(10, ['L', 1]); add(11, ['M', 1], ['C', 2]); add(12, ['L', 1]);
const xl = (f, r) => book(path.join(TMP, f), [['訂單', [H, ...r]]]);
// 假 Firestore：rounds 存在 window.__R，支援 get／runTransaction／點號路徑更新
const MOCK = `(() => { const set = (o, k, v) => { const p = k.split('.'), l = p.pop(); let t = o; p.forEach(x => t = t[x] = t[x] || {}); t[l] = v; };
  const ref = d => ({_d: d, get: async () => ({exists: true, id: d, data: () => JSON.parse(JSON.stringify(__R[d]))})}), rounds = {get: async () => ({docs: Object.keys(__R).map(d => ({id: d, data: () => JSON.parse(JSON.stringify(__R[d]))}))}), doc: ref};
  window.fbInit = fbInit = () => {}; window.__n = 0;
  fb = {auth: {currentUser: {email: 't@test.com', displayName: '測'}}, db: {collection: () => ({doc: () => ({get: async () => ({exists: true}), collection: () => rounds})}),
    batch: () => { const w = []; return {update: (r, u) => w.push([r, u]), commit: async () => w.forEach(([r, u]) => Object.entries(u).forEach(([k, v]) => set(__R[r._d], k, v)))}; },
    runTransaction: async f => { const w = [], r = await f({get: r => r.get(), update: (r, u) => w.push([r, u])}); w.forEach(([r, u]) => Object.entries(u).forEach(([k, v]) => set(__R[r._d], k, JSON.parse(JSON.stringify(v))))); __n++; return r; }}}; })()`;
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), box = () => p.locator('#cxBox').innerText();
  const swap = async (i, from, to, where) => { await p.click('#cxGo'); await p.fill('#cxText', `訂單編號：${id(i)}\n需求：${from}換${to}`); await p.click('#cxRead'); await wait(100); if(where) await p.check(`[data-cxw="0"][value="${where}"]`); return p.locator('#cxList').innerText(); };
  const go = async () => { await p.click('[data-cxdo="0"]'); await wait(350); const r = await p.locator('#cxReply').inputValue(); await p.click('#cxClose'); return r; };
  await p.setInputFiles('#file', xl('專案.xlsx', rows)); await wait(1500);
  await ev(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試'; $('#threshold').value = 5; $('#maxKinds').value = ''; const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true}));
    state.rounds.arr = {'SKU-M': {q: 12}, 'SKU-L': {q: 3}, 'SKU-C': {q: 3}}; group(); });
  const NMc = await ev(() => Object.fromEntries([...state.parsed.orders.values()].flatMap(o => [...o.items.keys()]).map(n => [skuOf(n).slice(4), n])));
  // ---- 還沒鎖定 ----
  await swap(12, 'L', 'M'); ok('還沒排單：不問包裹、不問運費', await p.locator('[data-cxw]').count() === 0 && await p.locator('[data-cxpay]').count() === 0); await go();
  ok('還沒排單：直接換好、沒有待處理', await ev(([i, n]) => [...state.parsed.orders.get(i).items].join() === n + ',1' && !cxOpen().length, [id(12), NMc.M]));
  await ev(() => $('#lockNow').click()); await wait(300);
  const L0 = await ev(() => JSON.parse(JSON.stringify(lockAll()))); ok('鎖定 12 單，M 用 12、L 用 1', Object.keys(L0).length === 12 && await ev(() => mrLeft('SKU-M') === 0 && mrLeft('SKU-L') === 2), String(await ev(() => [Object.keys(lockAll()).length, mrLeft('SKU-M'), mrLeft('SKU-L')])));
  // 建託運單＋下載過出庫單＋發布播種
  await ev(() => { const g = {}, w = {}, sg = {}; Object.keys(lockAll()).forEach((i, k) => { g[i] = hctSig(state.parsed.orders.get(i)); w[i] = {t: String(3504350000 + k * 7)}; sg[i] = 1; }); state.hctGot = g; state.wbGot = w; state.sgOut = sg;
    const s = Object.values(lockAll()).map(e => e.seq); state.published = [{taskId: 'T1', at: 1, name: '任務', from: Math.min(...s), to: Math.max(...s), n: s.length}];
    window.__R = {}; seedRounds().forEach(r => __R['00' + r.no] = JSON.parse(JSON.stringify({...r, placed: {}, checked: {}, picked: {}, flags: {}}))); seedBatches().forEach(b => __R['b00' + b.no] = JSON.parse(JSON.stringify({...b, checked: {}, issues: {}}))); group(); }); await ev(MOCK);
  const basket = i => ev(i => { for(const r of Object.values(__R)) for(const o of r.orders || []) if(o.id === i) return {o, is: (r.issues || {})[o.slot] || null, pl: r.placed, ck: r.checked}; return null; }, i);
  // ---- 批次裡的單、有貨 ----
  const b1 = L0[id(1)]; ok('第 1 單在批次裡', !!b1.batch); let t = await swap(1, 'M', 'L', 'wh'); ok('先看到還有幾件、單序不變', /還有 2 件沒配出去，可以換，單序不變/.test(t), t); let r = await go();
  ok('回覆沒有承諾補貨', /已換成新的商品，會照新的出貨/.test(r), r);
  ok('單序不變、移到散單、庫存一加一減', await ev(([i, s]) => { const o = state.result.orders.get(i); return o.seq === s && !o.batch && state.result.loose.includes(o) && mrLeft('SKU-M') === 1 && mrLeft('SKU-L') === 1; }, [id(1), b1.seq]));
  ok('其他單序批次都不變', await ev(L => Object.entries(lockAll()).every(([i, e]) => e.seq === L[i].seq && (e.batch || '') === (L[i].batch || '')), L0));
  t = await box(); ok('待處理：抽單、單獨撿、補印、出庫單', /單獨撿貨：單序/.test(t) && /不要跟那一批一起包/.test(t) && /印好新託運單/.test(t) && /把這張單的商品改掉/.test(t), t);
  ok('補印檔會列這張、寫商品改過', await ev(i => phoneReady().some(o => o.id === i) && hctStale(state.parsed.orders.get(i)) === '商品', id(1)));
  ok('播種批次標成不要包、有說明', await ev(s => { const b = Object.values(__R).find(r => r.kind === 'batch'), x = b.issues[s]; return x.type === 'cancel' && /改成單獨包/.test(x.note); }, b1.seq) && /播種頁已改/.test(await box()));
  // ---- 散單籃：沒開始／已開始 ----
  await ev(i => { for(const r of Object.values(__R)) for(const o of r.orders || []) if(o.id === i) o.note = '原備註'; }, id(9));
  t = await swap(9, 'M', 'L', 'wh'); ok('買 2 件可以選換幾件', await p.locator('[data-cxq]').count() === 1); await go(); let b = await basket(id(9));
  ok('沒開始的籃子：內容換好、加備註、不標紅', b.o.items.map(x => x.sku + x.qty).sort().join() === 'SKU-C1,SKU-L1,SKU-M1' && /^★客人換商品/.test(b.o.note) && /原備註/.test(b.o.note) && !b.is, JSON.stringify(b));
  ok('2 件只換 1 件：剩 1 件舊的', await ev(([i, m, l]) => { const x = state.parsed.orders.get(i).items; return x.get(m) === 1 && x.get(l) === 1; }, [id(9), NMc.M, NMc.L]));
  await ev(() => { state.rounds.arr['SKU-L'] = {q: 5}; group(); });
  await ev(i => { for(const r of Object.values(__R)) for(const o of r.orders || []) if(o.id === i) o.items.forEach(it => { r.placed[o.slot + '_' + it.k] = {by: 'x'}; }); }, id(11)); const b0 = await basket(id(11)); p.notes.length = 0; await swap(11, 'M', 'L', 'wh'); await go(); b = await basket(id(11));
  const kC = b0.o.items.find(x => x.sku === 'SKU-C').k, kM = b0.o.items.find(x => x.sku === 'SKU-M').k, left = Object.entries(b.pl).filter(([k, v]) => k.startsWith(b.o.slot + '_') && v).map(x => x[0]);
  ok('已放的籃子：標紅、換掉的要重放、沒換的勾還在', b.is && b.is.type === 'other' && left.join() === b.o.slot + '_' + kC && b.o.items.find(x => x.sku === 'SKU-L').k !== kM && /已標紅/.test(p.notes.join()), JSON.stringify([b, left, p.notes]));
  // ---- 沒貨 ----
  await ev(() => { state.rounds.arr['SKU-L'] = {q: 4}; group(); }); ok('L 沒有剩', await ev(() => mrLeft('SKU-L')) === 0); const s2 = L0[id(2)].seq;
  t = await swap(2, 'M', 'L', 'wh'); ok('沒貨先說會退回待貨', /會退回待貨/.test(t)); r = await go();
  ok('沒貨：退回待貨、回覆等補貨、列待處理', /補貨後再出貨/.test(r) && await ev(i => !lockAll()[i] && state.result.orders.get(i).held && state.parsed.orders.get(i).items.size === 1, id(2)) && /商品全部放回去/.test(await box()), await box());
  ok('播種頁也標不要包', await ev(s => { const b = Object.values(__R).find(r => r.kind === 'batch'); return /沒貨先退回/.test((b.issues[s] || {}).note); }, s2), JSON.stringify(await ev(() => Object.values(__R).find(r => r.kind === 'batch').issues)));
  await ev(() => { state.rounds.arr['SKU-L'] = {q: 5}; group(); }); ok('補貨後下一輪可以出這一單', await ev(() => mrReady) === 1);
  // ---- 重新整理、換訂單檔 ----
  await wait(900); await p.reload(); await wait(1500); await ev(MOCK.replace('window.__n = 0;', 'window.__R = {}; window.__n = 0;'));
  ok('重新整理後都還在', await ev(([a, b, l]) => state.parsed.orders.get(a).items.has(l) && state.parsed.orders.get(b).items.has(l) && !lockAll()[b] && cxOpen().length >= 3, [id(1), id(2), NMc.L]));
  p.notes.length = 0; await p.setInputFiles('#replaceFile', xl('新版.xlsx', rows.map(r => r[0] === id(1) ? [...r.slice(0, 4), 'SKU-L', NM.L, 1] : r))); await wait(1500);
  ok('換檔後修改保留；廠商自己改好的不會換兩次', await ev(([a, b, l]) => state.parsed.orders.get(a).items.get(l) === 1 && state.parsed.orders.get(a).items.size === 1 && state.parsed.orders.get(b).items.has(l) && state.cx.items[a][0].no === 1, [id(1), id(9), NMc.L]));
  ok('換檔不會跳「商品改過」紅字', await p.locator('#mrChg').count() === 0, await p.locator('#mrChg').count() ? await p.locator('#mrChg').innerText() : '');
  // ---- 新舊託運單（單號不同） ----
  const old = await ev(i => state.cx.oldT[i], id(1)); const d = await PDFDocument.create(); [`${id(1)} ${old}`, `${id(1)} 3999999990`, `${id(3)} 3888888880`].forEach(x => d.addPage([283, 283]).drawText(x, {x: 10, y: 100, size: 10})); fs.writeFileSync(path.join(TMP, 'w.pdf'), await d.save());
  await ev(() => { activeTab = 'wb'; group(); }); await p.setInputFiles('#wbFile', path.join(TMP, 'w.pdf')); await p.waitForFunction(() => !wbState.busy && wbState.labels.length === 3); await wait(200); while(await p.waitForFunction(() => $('#askDlg').open && /換補貨/.test($('#askTitle').textContent), null, {timeout: 3000}).then(() => 1, () => 0)){ await p.click('#askYes'); await ev(() => wbRefresh()); }   // v2.45 託運單齊了會問要不要傳到換補貨：每輪回答「不用」
  ok('舊單號那張不輸出、新的照常', await ev(i => { const r = wbResolve(); return r.oldL.length === 1 && r.oldL[0].id === i && !r.multi.length && [...r.groups.values()].flat().length === 2; }, id(1)));
  // ---- 只交了一部分 ----
  await p.click('[data-cxpart="0"]'); const seqs = Object.values(await ev(() => lockAll())).map(e => e.seq).sort((a, b) => a - b); await p.fill('#cxPtSeq', '9999'); await p.click('#cxPtOk'); ok('單序打錯：擋下並說明', /沒有這些單序/.test(await p.locator('#cxPtErr').innerText()) && await ev(() => $('#cxPtDlg').open));
  const sh = L0[id(3)].seq; await p.fill('#cxPtSeq', `${sh}～${sh}`); ok('顯示已交和剩幾單', /已交 1 單，還在倉庫 10 單/.test(await p.locator('#cxPtSum').innerText()), await p.locator('#cxPtSum').innerText()); await p.screenshot({path: path.join(TMP, '..', 'v231-part.png')}); await p.click('#cxPtOk');
  ok('畫面寫已交幾單', /已交 1／11 單/.test(await box()), await box()); t = await swap(3, 'M', 'L'); ok('已交的那單：直接當已交物流，要選運費', /已交物流/.test(t) && await p.locator('[data-cxpay]').count() === 1);
  await p.selectOption('[data-cxpay="0"]', 'wh'); await go(); t = await swap(4, 'M', 'L'); ok('同一輪沒交的：照樣問包裹在哪', await p.locator('[data-cxw="0"]').count() === 2); await p.click('#cxClose');
  await p.click('[data-cxpart="0"]'); ok('再打開記得上次填的', await p.inputValue('#cxPtSeq') === String(sh)); await p.click('#cxPtNo');
  // ---- 收回加回 ----
  await ev(() => { state.rounds.arr['SKU-L'] = {q: 7}; group(); }); await p.locator('[data-cxhold]').first().click(); await wait(200); await p.locator('[data-cxsend]').first().click(); await wait(400);
  const m0 = await ev(() => mrLeft('SKU-M')); await ev(() => document.querySelector('[data-cxback2]').closest('details').open = true); await p.screenshot({path: path.join(TMP, '..', 'v231-box.png'), fullPage: true}); await p.click('[data-cxback2="0"][data-v="ok"]'); await wait(200);
  ok('收回可以再賣：可用數量加回 1，清單收起', await ev(() => mrLeft('SKU-M')) === m0 + 1 && await p.locator('[data-cxback2]').count() === 0);
  // ---- 改回 ----
  await ev(() => [...document.querySelectorAll('#cxBox details')].forEach(d => d.open = true)); const at = await ev(i => Object.keys(state.cx.items).filter(k => state.parsed.orders.has(k)).indexOf(i), id(9)); await p.click(`[data-cxundoit="${at}"]`); await wait(300);
  ok('改回原本的商品', await ev(([i, m]) => state.parsed.orders.get(i).items.get(m) === 2, [id(9), NMc.M]));
  // ---- 沒開分輪 ----
  await p.setInputFiles('#file', xl('小專案.xlsx', rows.map(r => ['Z' + r[0], ...r.slice(1, 4), 'Q' + r[4], '小' + r[5].slice(3), r[6]]))); await wait(1800); await ev(() => { document.querySelector('#vendorYes') && document.querySelector('#vendorYes').click(); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測'; group(); $('#lockNow').click(); }); await wait(300);
  await p.click('#cxGo'); await p.fill('#cxText', `訂單編號：Z${id(5)}\n需求：M換L`); await p.click('#cxRead'); await p.check('[data-cxw="0"][value="wh"]'); await go();
  ok('沒開分輪：換好、單序不變、提醒先確認有貨、沒有重複紅字', await ev(i => state.parsed.orders.get(i).items.size === 1 && !!lockAll()[i], 'Z' + id(5)) && /到倉庫確認有/.test(await box()) && await p.locator('#chgBox').count() === 0, await box());
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
