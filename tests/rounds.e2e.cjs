// 分輪出貨（v1.99）：到多少出多少、再開下一輪不動前面的、不多配、短少退回。執行：node rounds.e2e.cjs
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rounds-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const NM = {A: '（1）上衣-M', B: '（2）上衣-L', C: '（3）帽子'};
const o = (i, its) => its.map(([k, q]) => [`TEST2026${String(i).padStart(4, '0')}`, `測試${i}`, `09120000${String(i).padStart(2, '0')}`, `台北市測試路${i}號`, `SKU-${k}`, NM[k], q]);
// 20 單只買 A、10 單 A+B、6 單 C、4 單 B+C
const rows = []; let n = 0;
for(let i = 0; i < 20; i++) rows.push(...o(++n, [['A', 1]]));
for(let i = 0; i < 10; i++) rows.push(...o(++n, [['A', 1], ['B', 1]]));
for(let i = 0; i < 6; i++) rows.push(...o(++n, [['C', 1]]));
for(let i = 0; i < 4; i++) rows.push(...o(++n, [['B', 1], ['C', 1]]));
const PH = ['採購單編號', '供應商公司', '庫存貨品名稱', '庫存SKU', '數量', '已收貨', '已收貨單位', '已收貨（損壞）', '狀態'];
const po = (f, q, no = 'PO-1', head = PH, dmg = {}) => book(path.join(TMP, f), [['Worksheet', [head, head.map(h => h === '採購單編號' ? no : ''), ...Object.entries(q).map(([k, v]) => head.map(h => ({'庫存貨品名稱': NM[k] || k, '庫存SKU': 'SKU-' + k, '數量': '100', '已收貨': String(v), '已收貨單位': `Unit: ${v}`, '已收貨（損壞）': String(dmg[k] || 0)})[h] ?? ''))]]]);
(async () => {
  const T = await open(), {ok, end} = checker(); let page = await T.ob();
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.setInputFiles('#file', book(path.join(TMP, '大專案.xlsx'), [['訂單', [H, ...rows]]])); await wait(1500);
  await ev(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; $('#threshold').value = 5; $('#maxKinds').value = ''; $('#sgChunk').value = 10; group(); });
  ok('沒勾選：沒有到貨分頁、沒有輪次列', await ev(() => !$('#mrBar') && !document.querySelector('[data-tab="arr"]') && !!document.querySelector('.availin') || (activeTab = 'sku', group(), !$('#mrBar') && !!document.querySelector('.availin'))));
  const toggle = v => ev(v => { const c = $('#multiRound'); c.checked = v; c.dispatchEvent(new Event('change', {bubbles: true})); }, v);
  // 勾選前填過的可出數量帶得過來，取消又回得去
  await ev(() => { availMap['(1)上衣-M'] = 7; shortSet.add('(3)帽子'); group(); });
  await toggle(true); ok('勾選前填過的數量帶進到貨表', await ev(() => mrCum('SKU-A') === 7 && mrCum('SKU-C') === 0 && shortSet.size === 0));
  await toggle(false); ok('還沒鎖定可以關掉，設定回到原本', await ev(() => !state.rounds && availMap['(1)上衣-M'] === 7 && shortSet.has('(3)帽子')));
  await ev(() => { availMap = {}; shortSet = new Set(); group(); }); await toggle(true);
  ok('沒有到貨數＝全部待貨，不是全部到齊', await ev(() => state.result.held.length === 40 && !state.result.loose.length && !state.result.groupList.length));
  ok('勾選後標題變 Pro Max、動畫不擋操作、自己消失', await ev(() => !$('#appPro').hidden && !!$('#ultFx') && getComputedStyle($('#ultFx')).pointerEvents === 'none') && (await wait(1900), await ev(() => !$('#ultFx') && !document.body.classList.contains('ult'))));
  ok('還沒有可出的單時不能鎖定', await ev(() => { $('#lockNow').click(); return !state.seqLock; }));

  const imp = async f => { await ev(() => { activeTab = 'arr'; group(); }); await page.setInputFiles('#mrPoFile', f); await wait(400); };
  const apply = async () => { await page.click('#mrDraftOk'); await wait(200); };
  const snap = () => ev(() => state.rounds.list.map(r => r.lock && Object.entries(r.lock.map).map(([id, e]) => `${id}:${e.seq}:${e.batch}`).sort().join()));
  const free = () => ev(() => ['A', 'B', 'C'].map(k => mrLeft('SKU-' + k)));
  // ---- 採購單匯入 ----
  page.notes.length = 0; await imp(book(path.join(TMP, '別的檔.xlsx'), [['x', [['品名', 'SKU', '數量'], ['a', 'SKU-A', 5]]]]));
  ok('不是採購單：擋下並說明缺哪兩欄', /庫存SKU/.test(page.notes.join()) && await ev(() => !mrDraft));
  page.notes.length = 0; await imp(po('壞數字.xlsx', {A: '12.5', B: 3})); ok('數字讀不懂：整份不套用', /整份先不套用/.test(page.notes.join()) && await ev(() => !mrDraft && mrCum('SKU-B') === 0));
  page.notes.length = 0; await imp(po('沒編號.xlsx', {A: 5}, '')); ok('沒有採購單編號：不套用（會重複加總）', /沒有採購單編號/.test(page.notes.join()) && await ev(() => !mrDraft));
  await imp(po('po1.xlsx', {A: 18, B: 3, X: 99}, 'PO-1', [...PH].reverse(), {A: 1}));   // 欄位順序不同也讀得到
  let t = await page.locator('#mrDraft').innerText();
  ok('先顯示差異、還沒套用', /2 種數量有變/.test(t) && await ev(() => mrCum('SKU-A') === 0 && state.result.held.length === 40), t);
  ok('列出採購單沒有的商品、損壞數', /帽子/.test(t) && /採購單沒有的 1 種/.test(t) && /損壞/.test(t) && /另有 1 種/.test(t), t);
  page.notes.length = 0; await ev(() => $('#dlHct').click()); ok('還沒套用不能下載', /還沒按「套用」/.test(page.notes.join()) && await ev(() => !state.seqLock));
  await apply();
  ok('第 1 輪只排貨夠的單、不拆單', await ev(() => { const r = state.result, os = [...r.orders.values()].filter(o => !o.held), use = {}; os.forEach(o => o.pItems.forEach((q, n) => use[n] = (use[n] || 0) + q)); return os.length === 18 && use['(1)上衣-M'] <= 18 && use['(1)上衣-M'] > 0 && (use['(2)上衣-L'] || 0) <= 3; }));
  // ---- 手動輸入：打字不重算、不重畫 ----
  await page.click('.mrin[data-k="SKU-A"]'); await page.keyboard.type('15'); await page.keyboard.press('Enter'); await page.keyboard.type('6'); await page.keyboard.press('Enter'); await page.keyboard.type('2');
  ok('連續打三格，每格都有進去、還沒重算', await ev(() => mrEdit['SKU-A'] === '15' && mrEdit['SKU-B'] === '6' && mrEdit['SKU-C'] === '2' && mrCum('SKU-A') === 18 && !$('#mrPend').hidden));
  page.notes.length = 0; await ev(() => $('#dlSg').click()); ok('改到一半不能下載出庫單', /3 格數字還沒按/.test(page.notes.join()));
  ok('被擋下後打到一半的數字還在', await ev(() => document.querySelector('.mrin[data-k="SKU-B"]').value === '6'));
  await page.fill('.mrin[data-k="SKU-C"]', 'abc'); await page.click('#mrSave'); ok('不是數字：不套用，標紅框', await ev(() => mrCum('SKU-A') === 18 && document.querySelector('.mrin[data-k="SKU-C"]').classList.contains('missing')));
  await page.click('#mrUndo'); ok('復原', await ev(() => !Object.keys(mrEdit).length && mrCum('SKU-A') === 18 && document.querySelector('.mrin[data-k="SKU-A"]').value === '18'));
  // ---- 第 1 輪鎖定 ----
  const dl = async sel => { const got = [], h = d => got.push(d); page.on('download', h); await ev(s => document.querySelector(s).click(), sel); for(let i = 0; i < 60 && !got.length; i++) await wait(100); await wait(400); page.off('download', h);
    const out = []; for(const d of got){ const f = path.join(TMP, Date.now() + '_' + d.suggestedFilename()); await d.saveAs(f); const push = (name, b) => { const wb = XLSX.read(b, {type: 'buffer'}); out.push({name, rows: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''}).slice(1)}); };
      if(/\.zip$/.test(f)){ const z = await require('jszip').loadAsync(fs.readFileSync(f)); for(const e of Object.values(z.files)) push(e.name, await e.async('nodebuffer')); } else push(d.suggestedFilename(), fs.readFileSync(f)); } return out; };
  const seqs = fs_ => fs_.flatMap(f => f.rows.map(r => +r[0])).sort((a, b) => a - b);
  let f = await dl('#dlHct');
  ok('下載上傳檔就鎖定第 1 輪，檔名有輪次', seqs(f).join() === Array.from({length: 18}, (_, i) => i + 1).join() && f.every(x => /第1輪/.test(x.name)) && await ev(() => !!state.rounds.list[0].lock), seqs(f) + f.map(x => x.name));
  const s1 = (await snap())[0];
  ok('貨不夠時不能開下一輪', await page.locator('#mrNext').isDisabled());
  await toggle(false); ok('鎖定後不能關掉分輪', await ev(() => !!state.rounds && $('#multiRound').checked));
  // ---- 又到貨 ----
  await imp(po('po1b.xlsx', {A: 25, B: 6, X: 99, C: 5})); t = await page.locator('#mrDraft').innerText(); ok('差異顯示 18→25', /18\s+25\s+\+7/.test(t), t); await apply();
  ok('第 1 輪完全沒變、沒有新單混進來', (await snap())[0] === s1 && await ev(() => state.result.orders.size - state.result.held.length === 18));
  ok('又匯入同一張採購單是換數字，不是加總', await ev(() => mrCum('SKU-A') === 25));
  await imp(po('另一張.xlsx', {C: 3}, 'PO-2')); t = await page.locator('#mrDraft').innerText(); ok('不同張採購單：警告會加總，取消就不變', /另一張採購單/.test(t) && /5\s+8\s+\+3/.test(t), t); await page.click('#mrDraftNo'); await wait(200);
  const rdy = await ev(() => mrReady); ok('按鈕寫可再出幾單', rdy > 0 && (await page.locator('#mrNext').innerText()).includes(`可再出 ${rdy} 單`));
  await page.click('#mrNext'); await wait(300);
  ok('第 2 輪單數和按鈕寫的一樣、單序接 19', await ev(r => { const os = [...state.result.orders.values()].filter(o => !o.held); return os.length === r && Math.min(...os.map(o => o.seq)) === 19; }, rdy));
  ok('第 2 輪畫面看不到第 1 輪的單', await ev(() => ![...state.result.orders.keys()].some(id => state.rounds.list[0].lock.map[id])));
  ok('第 2 輪批次代號 2- 開頭', await ev(() => state.result.groupList.every(g => /^2-/.test(g.code))));
  f = await dl('#dlSg');
  ok('下載出庫單也會鎖定；只有第 2 輪', await ev(() => !!state.rounds.list[1].lock) && f.every(x => /第2輪/.test(x.name)), f.map(x => x.name).join());
  ok('播種只有第 2 輪的單', await ev(() => { const L = state.rounds.list[1].lock.map, ids = [...seedRounds().flatMap(r => r.orders.map(o => o.seq)), ...seedBatches().flatMap(b => JSON.parse(b.list).map(o => o.seq))]; return ids.length === Object.keys(L).length && Math.min(...ids) === 19; }));
  ok('每種商品都沒有多配', (await free()).every(x => x >= 0), String(await free()));
  // ---- 重新整理、切換、備份 ----
  const s2 = await snap(); await wait(900); await page.reload(); await wait(1500);
  ok('重新整理後兩輪都還在、正在看第 2 輪', JSON.stringify(await snap()) === JSON.stringify(s2) && await ev(() => state.rounds.v === 1 && $('#multiRound').checked && $('#round').value === '2' && $('#round').disabled));
  await page.click('[data-mrv="0"]'); await wait(200);
  ok('切回第 1 輪：單序批次照舊、起始單序 1', await ev(() => [...state.result.orders.values()].filter(o => !o.held).length === 18 && $('#seqStart').value === '1') && (await snap())[0] === s1);
  f = await dl('#dlHct'); ok('第 1 輪重新下載內容一樣', seqs(f).length === 18 && seqs(f)[17] === 18);
  page.notes.length = 0; await ev(() => $('#lockClear').click()); ok('後面有鎖定的輪次：不能解除第 1 輪', /不能解除/.test(page.notes.join()) && (await snap())[0] === s1);
  ok('存檔的鎖定是兩輪合起來（別的專案比對用）', await ev(() => Object.keys(collectProject().seqLock.map).length === Object.keys(state.rounds.list[0].lock.map).length + Object.keys(state.rounds.list[1].lock.map).length));
  // ---- 短少：退回待貨 ----
  await ev(() => { activeTab = 'arr'; group(); }); const used = await ev(() => mrUsedNow.get('SKU-A'));
  await page.fill('.mrin[data-k="SKU-A"]', String(used - 2)); await page.click('#mrSave'); await wait(200);
  ok('短少 2 件：紅字提醒，不自動改已鎖定的單', await page.locator('#mrOver').count() === 1 && JSON.stringify(await snap()) === JSON.stringify(s2));
  const pick = await ev(() => [...mrPick].map(id => lockAll()[id].seq)); ok('先勾好單序最後面的 2 單', pick.length === 2 && await ev(p => { const all = Object.values(lockAll()).filter(e => e.it.some(x => x[1] === 'SKU-A')).map(e => e.seq).sort((a, b) => b - a); return p.sort((a, b) => b - a).join() === all.slice(0, 2).join(); }, pick));
  page.notes.length = 0; await page.click('#mrPullGo'); await wait(300);
  ok('退回後不再多配，提醒抽掉哪些單序', await ev(() => mrOver().size === 0) && pick.every(s => page.notes.join('\n').includes(String(s))));
  ok('v2.13 退回名單超過 60 單也全部列出，分輪次、單序小到大', await ev(() => { const old = state.rounds.pulled;
    state.rounds.pulled = [...Array.from({length: 100}, (_, i) => ({id: 'x' + i, name: i === 0 ? '<b>名' : '人' + i, no: 1, seq: 100 - i})), {id: 'y', name: '乙', no: 2, seq: 120}]; activeTab = 'arr'; group();
    const el = $('#mrPulled'); el.closest('details').open = true; const t = el.innerText, q = [...t.matchAll(/#(\d+)/g)].map(m => +m[1]); const r = /共 101 單/.test(t) && /第 1 輪 100 單/.test(t) && /第 2 輪 1 單/.test(t) && q.length === 101 && q.every((x, i) => !i || x > q[i - 1]) && t.includes('<b>名');
    state.rounds.pulled = old; group(); return r; }));
  ok('退回的單回到待貨、出庫單紀錄拿掉', await ev(() => state.rounds.pulled.every(p => !lockAll()[p.id] && !state.sgOut[p.id])));
  await page.fill('#mrSeq', '3、999').catch(() => {}); await ev(() => { document.querySelector('.mrpull').open = true; }); await page.fill('#mrSeq', '3、999'); page.notes.length = 0; await page.click('#mrSeqAdd'); await wait(200);
  ok('自己輸入單序：找得到的加進清單、找不到的說明', /999/.test(page.notes.join()) && await page.locator('[data-mrpick]:checked').count() === 1); await page.click('#mrPullGo'); await wait(300);
  // ---- 第 3 輪：全部到齊 ----
  await imp(po('po1c.xlsx', {A: 100, B: 100, C: 100})); t = await page.locator('#mrDraft').innerText(); ok('手動改過的會提醒將被採購單取代', /手動改過/.test(t), t); await apply();
  const mx = await ev(() => mrMaxSeq()); await page.click('#mrNext'); await wait(300); await ev(() => $('#lockNow').click()); await wait(300);
  const all = await ev(() => { const s = [], ids = []; state.rounds.list.forEach(r => Object.entries(r.lock.map).forEach(([id, e]) => { s.push(e.seq); ids.push(id); })); return {s, ids, pulled: state.rounds.pulled.map(p => p.seq), min3: Math.min(...Object.values(state.rounds.list[2].lock.map).map(e => e.seq))}; });
  ok('40 單每單剛好出一次', all.ids.length === 40 && new Set(all.ids).size === 40);
  ok('單序沒有重複，退回的舊單序沒有再用', new Set(all.s).size === 40 && !all.pulled.some(x => all.s.includes(x)) && all.min3 === mx + 1);
  ok('全部需要的貨剛好配完', await ev(() => mrRows().every(r => r.used === r.need && r.lack === 0)));
  // ---- 換訂單檔：已鎖定的單不見了，用掉的貨仍算用掉 ----
  const u0 = await ev(() => mrUsedNow.get('SKU-A')); await page.setInputFiles('#replaceFile', book(path.join(TMP, '新版.xlsx'), [['訂單', [H, ...rows.slice(5)]]])); await wait(1500);
  ok('換檔後少了 5 單，已用掉的貨不變、輪次還在', await ev(u => mrUsedNow.get('SKU-A') === u && state.rounds.list.length === 3, u0));
  // ---- 兩個分頁同時開 ----
  await wait(900); const p2 = await T.ob(); await p2.waitForTimeout(1500); await p2.evaluate(async () => { state.rounds.arr['SKU-A'] = {q: 500}; await saveProjectNow(); });
  page.notes.length = 0; await ev(async () => { state.rounds.arr['SKU-A'] = {q: 1}; await saveProjectNow(); });
  ok('舊分頁不會蓋掉新分頁的內容', /另一個分頁/.test(page.notes.join()) && await p2.evaluate(async () => (await dbGet(state.projectId)).rounds.arr['SKU-A'].q === 500)); await p2.close();
  // ---- 新專案不帶過去 ----
  await page.reload(); await wait(1500); await page.setInputFiles('#file', book(path.join(TMP, '別家.xlsx'), [['訂單', [H, ...o(80, [['A', 1]])]]])); await wait(1800);
  ok('新專案沒有分輪、全部可出', await ev(() => $('#appPro').hidden && !state.rounds && !$('#multiRound').checked && !state.result.held.length && !$('#round').disabled));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
