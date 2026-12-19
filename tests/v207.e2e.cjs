// v2.07 沒有訂單編號的單（無單號-列號）：更換訂單檔、重新整理後都要沿用原本的單序，不能變成「少了」又多一張新單（會重複出貨）。
// 收件人＋電話＋商品內容完全一樣才算同一張；兩張以上一模一樣的不自動對，🔴 列出來給人決定。執行：cd tests && node v207.e2e.cjs
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v207-'));
const H = ['訂單號碼', '收件人姓名', '收件人手機', '送貨地址', '商品名稱', '商品數量', '送貨方式'];
const row = (id, n, it = '海報', q = 1, ph) => [id, '陳' + n, ph ?? ('09' + (20000000 + n)), '台北市信義區松仁路' + n + '號', it, q, '宅配'];
// base：A1001～A1020，最後一張沒有單號（徽章 1、帽子 2）
const BASE = [H, ...Array.from({length: 20}, (_, i) => row('A' + (1001 + i), i + 1, i % 2 ? '海報' : '毛巾')), row('', 97, '徽章'), row('', 97, '帽子', 2)];
// 重複：兩張一模一樣的無單號訂單（中間隔一張，才不會被併成同一張）
const DUP = [H, ...Array.from({length: 10}, (_, i) => row('A' + (1001 + i), i + 1)), row('', 88, '徽章'), row('A1011', 11), row('', 88, '徽章'), row('A1012', 12)];
const F = {
  base: book(path.join(TMP, 'base.xlsx'), [['訂單', BASE]]),
  cut2: book(path.join(TMP, 'cut2.xlsx'), [['訂單', BASE.filter(r => !['A1003', 'A1004'].includes(r[0]))]]),   // 前面刪兩列：無單號的列號變了
  other: book(path.join(TMP, 'other.xlsx'), [['訂單', [...BASE.filter(r => !['A1003', 'A1004'].includes(r[0]) && r[0] !== ''), row('', 97, '徽章'), row('', 97, '帽子', 3)]]]),   // 同一個人但內容不同＝不是同一張
  dup: book(path.join(TMP, 'dup.xlsx'), [['訂單', DUP]]),
  dupCut: book(path.join(TMP, 'dup_cut.xlsx'), [['訂單', DUP.filter(r => r[0] !== 'A1002')]]),
};

(async () => {
  const {ok, end} = checker(), ERRS = [];
  const set = (p, k, v) => p.evaluate(([k, v]) => { const e = $(k); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }, [k, v]);
  const start = async (T, f) => { const p = await T.ob(); await p.waitForTimeout(700); await p.setInputFiles('#file', f); await p.waitForTimeout(2000);
    await p.evaluate(() => document.querySelector('input[name="outSys"][value="sg"]').click()); await set(p, '#sender', '易方物流'); await p.evaluate(() => $('#dlHct').click()); await p.waitForTimeout(1500); return p; };
  const replace = async (p, f) => { p.notes.length = 0; await p.setInputFiles('#replaceFile', f); await p.waitForTimeout(2500); };
  const must = p => p.evaluate(() => { const e = document.querySelector('#checklist .ck-must'); return e ? e.innerText : ''; });
  const noId = p => p.evaluate(() => [...state.result.orders.values()].filter(o => /^無單號-/.test(o.id)).map(o => ({id: o.id, seq: o.seq, held: !!o.held, items: [...o.items].map(([n, q]) => n + q).join()})).sort((a, b) => (a.seq ?? 1e9) - (b.seq ?? 1e9)));

  // ================= 一張無單號：前面刪兩列 =================
  {
    const T = await open(), p = await start(T, F.base);
    const before = await noId(p), n0 = await p.evaluate(() => state.result.orders.size);
    ok('前提：有一張無單號訂單、已鎖定', before.length === 1 && before[0].seq != null && await p.evaluate(() => !!state.seqLock), JSON.stringify(before));
    await replace(p, F.cut2);
    const cf = p.notes.find(x => /要把「/.test(x)) || '';
    ok('H1 更換前的確認視窗：無單號那張不算少了', !/無單號/.test(cf) && /A1003/.test(cf), cf);
    const after = await noId(p);
    ok('H1 換檔後：無單號那張沿用原本的單序', after.length === 1 && after[0].seq === before[0].seq && after[0].id === before[0].id && !after[0].held, JSON.stringify(before) + ' → ' + JSON.stringify(after));
    ok('H1 換檔後：沒有多一張新單（訂單數只少 2）', await p.evaluate(() => state.result.orders.size) === n0 - 2);
    ok('H1 換檔後：🔴 沒有把無單號列成少了', !/無單號/.test(await must(p)), await must(p));
    await p.waitForTimeout(1200); await p.reload(); await p.waitForTimeout(2500);
    const re = await noId(p);
    ok('H1 重新整理後：單序還是一樣', re.length === 1 && re[0].seq === before[0].seq && re[0].id === before[0].id, JSON.stringify(re));
    // 同一個人、內容不同：不是同一張
    await replace(p, F.other);
    const ot = await noId(p);
    ok('H1 內容不同（帽子 2 → 3）：不當成原本那張', ot.length === 1 && ot[0].id !== before[0].id, JSON.stringify(ot));
    ok('H1 內容不同：原本那張列在 🔴 少了', /無單號/.test(await must(p)), await must(p));
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= 兩張一模一樣的無單號 =================
  {
    const T = await open(), p = await start(T, F.dup);
    const before = await noId(p);
    ok('前提：兩張一模一樣的無單號訂單、都有單序', before.length === 2 && before.every(x => x.seq != null), JSON.stringify(before));
    await replace(p, F.dupCut);
    let after = await noId(p), m = await must(p);
    ok('H1 重複：不自動對、不給新單序（先待貨）', after.length === 2 && after.every(x => x.held && x.seq == null), JSON.stringify(after));
    ok('H1 重複：🔴 列出單序、收件人、內容，請人決定', /一模一樣/.test(m) && /陳88/.test(m) && /徽章/.test(m) && new RegExp(`單序 ?${before[0].seq}`).test(m), m);
    await p.evaluate(() => $('#noIdPair').click()); await p.waitForTimeout(1200);
    after = await noId(p); m = await must(p);
    ok('H1 按「照順序對回原本的單序」：兩張都拿回原單序', JSON.stringify(after.map(x => x.seq)) === JSON.stringify(before.map(x => x.seq)) && after.every(x => !x.held), JSON.stringify(after));
    ok('H1 對好後 🔴 消失', !/一模一樣/.test(m) && !/無單號/.test(m), m);
    await p.waitForTimeout(1200); await p.reload(); await p.waitForTimeout(2500);
    ok('H1 對好後重新整理：單序還是一樣', JSON.stringify((await noId(p)).map(x => x.seq)) === JSON.stringify(before.map(x => x.seq)));
    ERRS.push(...T.errs); await T.browser.close();
  }
  ok('沒有頁面錯誤', !ERRS.length, ERRS.join('\n'));
  end();
})().catch(e => { console.error(e); process.exit(1); });
