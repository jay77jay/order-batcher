// v2.06 第五輪（Pro Max 一萬單測試後）：G1 短少退回的預選先找最新一輪、前面輪次要標「可能已寄出」；G2 匯入中填的寄件人不會被清掉、寄件人空白按下載有提示；
// G3 更換訂單檔少了鎖定的單：確認視窗和 🔴 張數一致。執行：cd tests && node v206.e2e.cjs
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v206-'));

// 演唱會周邊訂單（同 /home/claude/pm/gen.cjs，固定亂數）
function gen(N){
  let s = 20261219; const R = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, K = 60;
  const NM = k => `（${k}）商品${String(k).padStart(2, '0')}`, SK = k => `SKU-${String(k).padStart(2, '0')}`;
  const w = []; for(let k = 1; k <= K; k++) w.push(1 / Math.pow(k, 0.9)); const W = w.reduce((a, b) => a + b);
  const pick = () => { let r = R() * W; for(let k = 0; k < K; k++){ r -= w[k]; if(r <= 0) return k + 1; } return K; };
  const rows = [['訂單編號', '下單時間', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量']], need = {};
  for(let i = 1; i <= N; i++){ const id = 'PM' + String(i).padStart(6, '0'), r = R(), n = r < .4 ? 1 : r < .7 ? 2 : r < .9 ? 3 : 4, set = new Set(); while(set.size < n) set.add(pick());
    const t = new Date(Date.UTC(2026, 10, 1) + i * 137000).toISOString().replace('T', ' ').slice(0, 19);
    for(const k of set){ const q = R() < .15 ? 2 : 1; need[SK(k)] = (need[SK(k)] || 0) + q; rows.push([id, t, '客' + i, '09' + String(10000000 + i).padStart(8, '0'), ['台北市', '新北市', '台中市', '高雄市'][i % 4] + '中山路' + i + '號', SK(k), NM(k), q]); } }
  return {file: book(path.join(TMP, `orders${N}.xlsx`), [['訂單', rows]]), need, NM};
}
const PH = ['採購單編號', '供應商公司', '庫存貨品名稱', '庫存SKU', '數量', '已收貨', '已收貨單位', '已收貨（損壞）', '狀態'];
const po = (f, q, G) => book(path.join(TMP, f + '.xlsx'), [['Worksheet', [PH, PH.map(h => h === '採購單編號' ? 'PO-1' : ''), ...Object.entries(q).map(([k, v]) => PH.map(h => ({'庫存貨品名稱': G.NM(+k.slice(4)), '庫存SKU': k, '數量': String(G.need[k]), '已收貨': String(v), '已收貨單位': `Unit: ${v}`, '已收貨（損壞）': '0'})[h] ?? ''))]]]);
// novice（第一輪測試檔）＋只有前 50 張
function noviceRows(){
  const rows = [['訂單號碼', '收件人姓名', '收件人手機', '送貨地址', '商品名稱', '商品數量', '送貨方式']];
  let n = 0; const add = (its, x = {}) => { n++; const id = 'A' + (1000 + n); its.forEach(([nm, q]) => rows.push([x.id ?? id, '陳' + n, x.ph ?? ('09' + (20000000 + n)), x.ad ?? ('台北市信義區松仁路' + n + '號'), nm, q, x.ship ?? '宅配'])); };
  for(let i = 0; i < 30; i++) add([['T恤 黑 M', 1]]); for(let i = 0; i < 20; i++) add([['毛巾', 1], ['貼紙', 1]]);
  const its = ['海報', '帽子', '徽章', '馬克杯', '托特包', '明信片'];
  for(let i = 0; i < 40; i++) add([[its[i % 6], 1], [its[(i + 2) % 6], 1 + (i % 2)]], {ship: i % 3 ? '宅配' : '7-11'});
  add([['海報', 1]], {ph: 912345678}); add([['海報', 1]], {ph: '0912-345-678'}); add([['海報', 1]], {ph: '02-2345678'});
  add([['帽子', 1]], {ad: ''}); add([['帽子', '2個']]); add([['帽子', 0]]); add([['徽章', 1]], {id: ''});
  return rows;
}
const NOV = noviceRows();
const NOVICE = book(path.join(TMP, 'novice.xlsx'), [['訂單', NOV]]);
const HALF = book(path.join(TMP, 'r7_half.xlsx'), [['訂單', NOV.filter((r, i) => i === 0 || (/^A1\d{3}$/.test(r[0]) && +r[0].slice(1) <= 1050))]]);

(async () => {
  const {ok, end} = checker(), ERRS = [];
  const set = (p, k, v) => p.evaluate(([k, v]) => { const e = $(k); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }, [k, v]);

  // ================= G1 分輪短少：退回的預選 =================
  {
    const G = gen(300), T = await open(), p = await T.ob(); await p.waitForTimeout(700);
    const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
    await p.setInputFiles('#file', G.file); await p.waitForFunction(() => state.result && state.result.orders.size > 0, null, {timeout: 60000}); await wait(1500);
    await ev(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; $('#sender').dispatchEvent(new Event('input', {bubbles: true})); group(); });
    await ev(() => { const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); }); await wait(2000);
    const imp = async f => { await ev(() => { activeTab = 'arr'; group(); }); await p.setInputFiles('#mrPoFile', f); await wait(1200); await p.click('#mrDraftOk'); await wait(1500); };
    const a1 = {}, a2 = {}; Object.keys(G.need).forEach((k, i) => { a1[k] = Math.floor(G.need[k] * [0, .2, .5, .8, 1, 1.2][i % 6]); a2[k] = Math.max(a1[k], Math.floor(G.need[k] * [.5, .6, .9, 1, 1, 1.2][i % 6])); });
    await imp(po('po_r1', a1, G)); await ev(() => $('#lockNow').click()); await wait(1200);
    await imp(po('po_r1b', a2, G)); await p.click('#mrNext'); await wait(2500); await ev(() => $('#lockNow').click()); await wait(1200);
    const short = async n => { const u = await ev(() => mrUsedNow.get('SKU-02')); await ev(() => { activeTab = 'arr'; group(); }); await p.fill('.mrin[data-k="SKU-02"]', String(u - n)); await p.click('#mrSave'); await wait(1500);
      return ev(() => { const rows = mrPullRows(mrOver()), last = Math.max(...state.rounds.list.filter(r => r.lock).map(r => r.no)); return {last, picked: rows.filter(x => mrPick.has(x.id)).map(x => x.no), order: rows.map(x => x.no), txt: document.querySelector('.mrpull') ? document.querySelector('.mrpull').innerText : ''}; }); };
    // 少 2 件：第 2 輪就夠退
    let r = await short(2);
    ok('G1 第 2 輪夠退時：預選只有第 2 輪的單', r.picked.length > 0 && r.picked.every(n => n === r.last), JSON.stringify(r.picked));
    ok('G1 第 2 輪夠退時：沒有提醒「也勾了前面輪次」', !/也勾了前面輪次/.test(r.txt), r.txt.slice(0, 300));
    // 再少 30 件：第 2 輪不夠，才往第 1 輪找
    r = await short(30);
    const firstOld = r.picked.findIndex(n => n < r.last);
    ok('G1 不夠退時：先勾完最新一輪，才勾前面輪次', firstOld > 0 && r.picked.slice(0, firstOld).every(n => n === r.last) && r.picked.slice(firstOld).every(n => n < r.last), JSON.stringify(r.picked));
    ok('G1 清單排序：最新一輪在前', r.order.every((n, i) => i === 0 || n <= r.order[i - 1] || false), JSON.stringify(r.order.slice(0, 40)));
    ok('G1 前面輪次的單標「第 1 輪・可能已寄出」', /第 1 輪・可能已寄出/.test(r.txt), r.txt.slice(0, 300));
    p.notes.length = 0; await p.evaluate(() => { window.confirm = m => { window.__cf = m; return false; }; }); await p.click('#mrPullGo'); await wait(300);
    const cf = await ev(() => window.__cf || '');
    ok('G1 確認視窗寫出前面輪次的單可能已寄出', /第 1 輪/.test(cf) && /可能已寄出/.test(cf), cf);
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= G2 匯入中填的寄件人 =================
  {
    const G = gen(10000), T = await open(), p = await T.ob(); await p.waitForTimeout(700);
    await p.setInputFiles('#file', G.file); await p.waitForFunction(() => state.result && state.result.orders.size > 0, null, {timeout: 180000, polling: 10});
    await set(p, '#sender', '測試寄件人'); await set(p, '#cvsSender', '超商寄件'); await p.evaluate(() => document.querySelector('input[name="outSys"][value="yc"]').click());
    await p.waitForTimeout(5000);
    const v = await p.evaluate(() => ({s: $('#sender').value, c: $('#cvsSender').value, o: state.outSys}));
    ok('G2 匯入中馬上填的寄件人 5 秒後還在', v.s === '測試寄件人', JSON.stringify(v));
    ok('G2 超商寄件人、出庫系統也沒被蓋掉', v.c === '超商寄件' && v.o === 'yc', JSON.stringify(v));
    await set(p, '#sender', ''); p.notes.length = 0;
    await p.evaluate(() => $('#dlHct').click()); await p.waitForTimeout(800);
    ok('G2 寄件人空白按下載：有提示', p.notes.some(x => /要填寄件人/.test(x) && /跳到寄件人欄/.test(x)), JSON.stringify(p.notes));
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= G3 更換訂單檔少了鎖定的單 =================
  {
    const T = await open(), p = await T.ob(); await p.waitForTimeout(700);
    await p.setInputFiles('#file', NOVICE); await p.waitForTimeout(2000);
    await p.evaluate(() => document.querySelector('input[name="outSys"][value="sg"]').click()); await set(p, '#sender', '易方物流');
    await p.evaluate(() => $('#dlHct').click()); await p.waitForTimeout(1500);
    p.notes.length = 0; await p.setInputFiles('#replaceFile', HALF); await p.waitForTimeout(2500);
    const cf = p.notes.find(x => /要把「/.test(x)) || '';
    const red = await p.evaluate(() => { const e = document.querySelector('#checklist .ck-must'); return e ? e.innerText : ''; });
    const nC = +((cf.match(/少了 (\d+) 張/) || [])[1] || -1), nR = +((red.match(/訂單檔裡少了已經鎖定的單 (\d+) 張/) || [])[1] || -2);
    ok('G3 確認視窗和 🔴 的張數一樣', nC === nR && nC > 0, `確認 ${nC}／🔴 ${nR}`);
    ok('G3 沒單號的單也列出來（單序＋無單號）', /單序\d+ ?無單號/.test(cf) && /單序\d+ ?無單號/.test(red), cf + '\n' + red);
    const sq = t => (t.match(/單序(\d+)/g) || []).slice(0, 10).join();
    ok('G3 列出的單序一樣', sq(cf) && sq(cf) === sq(red), `${sq(cf)} | ${sq(red)}`);
    // r4 測試裡的 r7_half 也用同一個函式：🔴 和確認視窗都含同一張無單號
    const nid = t => (t.match(/單序(\d+) ?無單號/) || [])[1]; ok('G3 無單號那張的單序兩邊一樣', nid(cf) && nid(cf) === nid(red), `${nid(cf)} | ${nid(red)}`);
    ERRS.push(...T.errs); await T.browser.close();
  }
  ok('沒有頁面錯誤', !ERRS.length, ERRS.join('\n'));
  end();
})().catch(e => { console.error(e); process.exit(1); });
