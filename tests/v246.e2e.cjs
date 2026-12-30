// v2.46 照情況帶路：每一步都指得到、不改資料、沒訂單也能看、手機寬度。全部假資料
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v246-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量', '物流方式', '門市店號'];
const row = (i, x = {}) => [`GD${1000 + i}`, `測試${'甲乙丙丁戊己庚辛'[i % 8]}`, x.ph ?? `09120000${10 + i}`, x.ad ?? `台北市測試路${i + 1}號`, `SKU-${i % 7}`, `（${i % 7}）測試商品${i % 7}`, 1, x.sh || '新竹物流', x.st || ''];
const R = [...Array.from({length: 24}, (_, i) => row(i)), row(24, {ph: '0912'}), row(25, {sh: '7-11', ph: '123', ad: '', st: '123456'}), row(26, {sh: '7-11', ad: '測試門市', st: '123456'})];
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), wait = ms => p.waitForTimeout(ms);
  // 走完每一條：回傳每一步指到誰、是不是備援、有沒有被說明框蓋住
  const walk = () => p.evaluate(async () => { const out = []; for(const g of GUIDES.flatMap(x => x[1])){ $('#gdBtn').click(); document.querySelector(`[data-gdid="${g.id}"]`).click();
    for(let i = 0; i < g.s.length; i++){ await new Promise(f => setTimeout(f, 30)); const on = [...document.querySelectorAll('.gdOn')], b = document.getElementById('gdBar'), e = on[0], r = e && e.getBoundingClientRect(), B = b.getBoundingClientRect();
      out.push({k: g.id + (i + 1), n: on.length, first: !!(e && e.matches(gdSplit(g.s[i][1])[0])), note: b.querySelector('.n').textContent, tab: !g.s[i][0] || activeTab === g.s[i][0], vis: !!e && r.top < innerHeight && r.bottom > 0,
        hide: !!e && r.top >= B.top - 10 && r.left < B.right && r.right > B.left}); b.querySelector('[data-gd="1"]').click(); }
    out.push({k: g.id + '-end', end: !document.getElementById('gdBar') && !document.querySelector('.gdOn')}); } return out; });
  const bad = (a, f) => a.filter(f).map(x => x.k).join(',');
  // 備援以外的位置也要真的存在於程式裡（改名時會抓到）
  const src = fs.readFileSync(path.join(__dirname, '..', 'order-batcher.html'), 'utf8'), cut = src.slice(0, src.indexOf('const GUIDES')) + src.slice(src.indexOf('let GD = null'));
  const names = await p.evaluate(() => GUIDES.flatMap(x => x[1]).flatMap(g => g.s).flatMap(s => [...s[1].matchAll(/#([A-Za-z][\w-]*)|\[(data-\w+)/g)].map(m => m[1] || m[2])));
  const lost = [...new Set(names)].filter(n => !new RegExp(`id="${n}"|b\\('${n}'|${n}=`).test(cut) && !/^panel-(wb|sku|held|phone|cvs)$/.test(n)); ok('說明裡的位置都還在', !lost.length, lost.join());
  // ---- 還沒有訂單 ----
  await wait(500); let w = await walk();
  ok('沒訂單：不會壞，走完都收起來', !T.errs.length && !bad(w, x => x.end === false), T.errs.join() + bad(w, x => x.end === false));
  ok('沒訂單：指不到的有說明', !bad(w, x => x.n === 0 && !/還沒匯入訂單/.test(x.note)), bad(w, x => x.n === 0 && !x.note));
  // ---- 日常 ----
  await p.setInputFiles('#file', book(path.join(TMP, '假訂單.xlsx'), [['訂單', [H, ...R]]])); await p.waitForFunction(() => state && state.result && state.projectId, null, {timeout: 20000}); await wait(1500);
  const snap = () => p.evaluate(async () => { const r = (await dbAll()).map(x => { const y = {...x}; delete y.fileData; return y; }); const ls = {}; for(let i = 0; i < localStorage.length; i++) ls[localStorage.key(i)] = localStorage.getItem(localStorage.key(i)); return JSON.stringify([r, ls, [...document.querySelectorAll('input:not([type=file]),select')].map(e => e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value)]); });
  for(const mode of ['daily', 'project']){
    await p.evaluate(m => { setMode(m, true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; group(); }, mode); await wait(1500);
    if(mode === 'project'){ await p.evaluate(() => { $('#sceneMr').click(); $('#sceneBox').click(); }); await wait(1500); }
    const tab0 = await p.evaluate(() => { activeTab = 'batch'; group(); return 1; }); await wait(1200);
    const a = await snap(); w = await walk(); await wait(1200); const b = await snap();
    ok(`${mode}：走完全部，設定、訂單、存檔完全沒變`, a === b, (() => { let i = 0; while(i < a.length && a[i] === b[i]) i++; return a.slice(i - 80, i + 60) + ' ⇒ ' + b.slice(i - 80, i + 60); })());
    ok(`${mode}：一次只框一個、走完收起`, !bad(w, x => x.n > 1 || x.end === false), bad(w, x => x.n > 1 || x.end === false));
    ok(`${mode}：框的地方在畫面上、沒被說明框蓋住`, !bad(w, x => x.n && (!x.vis || x.hide)), bad(w, x => x.n && !x.vis) + ' / ' + bad(w, x => x.hide));
    ok(`${mode}：分頁有切過去（或說明沒有）`, !bad(w, x => x.tab === false && !x.note), bad(w, x => x.tab === false && !x.note));
    console.log(`  ${mode} 指不到：${bad(w, x => x.n === 0)}\n  ${mode} 用備援：${bad(w, x => x.n && !x.first)}`);
    const must = mode === 'daily' ? /^(new|seed|find|phone|change[14]|cvs[1234]|short[124]|makeup[14]|call1|wb[12]|aso1|end[134])/ : /^(round[1-5]|box|new[1-9]|phone[12])/;
    ok(`${mode}：該有的都指得到`, !bad(w, x => must.test(x.k) && x.n === 0), bad(w, x => must.test(x.k) && x.n === 0));
  }
  // ---- 重畫後黃框還在、換一個、關閉 ----
  await p.click('#gdBtn'); await p.screenshot({path: path.join(TMP, 'menu.png')}); await p.click('[data-gdid="phone"]'); await wait(200); await p.screenshot({path: path.join(TMP, 'phone.png')});
  await p.evaluate(() => group()); await p.mouse.click(700, 5); await wait(700); ok('畫面重畫後黃框補回來', await p.locator('.gdOn').count() === 1);
  await p.click('[data-gd="m"]'); await p.click('[data-gdid="round"]'); await p.click('[data-gd="1"]'); await wait(300); await p.screenshot({path: path.join(TMP, 'round2.png')}); ok('換一個', /第 2／6 步/.test(await p.innerText('#gdBar')));
  await p.click('[data-gd="-1"]'); ok('上一步', /第 1／6 步/.test(await p.innerText('#gdBar'))); await p.click('[data-gd="x"]'); ok('關閉後畫面乾淨', await p.locator('#gdBar,.gdOn').count() === 0);
  // ---- 鎖定、有單號之後才出現的 ----
  const q = await T.ob(); await q.setInputFiles('#file', book(path.join(TMP, '第二批.xlsx'), [['訂單', [H, ...Array.from({length: 6}, (_, i) => { const r = row(i); r[0] = 'HH' + i; r[4] = 'ZZ-' + i; r[5] = '別款' + i; return r; })]]])); await q.waitForFunction(() => state && state.result && state.parsed.orders.has('HH0'), null, {timeout: 20000}); await wait(800);
  await q.evaluate(() => { setMode('daily', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; state.vendorAsk = null; group(); $('#lockNow').click(); activeTab = 'wb'; group(); }); await wait(500);
  await q.setInputFiles('#wbFile', book(path.join(TMP, 'm.xlsx'), [['對照', [['訂單編號', '託運單號'], ...Array.from({length: 6}, (_, i) => ['HH' + i, '388744500' + i])]]])); await wait(900);
  await q.fill('#ordQ', '3887445002'); await q.press('#ordQ', 'Enter'); await wait(500);
  const at = async (id, n) => { await q.click('#gdBtn'); await q.click(`[data-gdid="${id}"]`); for(let i = 1; i < n; i++) await q.click('[data-gd="1"]'); return q.evaluate(() => { const e = document.querySelector('.gdOn'); return e ? e.id || Object.keys(e.dataset)[0] : ''; }); };
  const got = [await at('aso', 2), await at('end', 2), await at('call', 2)]; ok('鎖定後：傳換補貨、記錄物流來電指得到', got.join() === 'asoBox,asoBox,ordcall', got.join());
  // ---- 手機 ----
  await p.setViewportSize({width: 390, height: 800}); await p.evaluate(() => scrollTo(0, 0)); await wait(300); await p.screenshot({path: path.join(TMP, 'm0.png')}); await p.click('#gdBtn'); await p.screenshot({path: path.join(TMP, 'm1.png')});
  ok('手機：選單沒有超出', await p.evaluate(() => { const d = $('#gdDlg').getBoundingClientRect(); return d.left >= 0 && d.right <= innerWidth && d.bottom <= innerHeight; })); await p.click('#gdClose');
  w = await walk(); ok('手機：框的地方看得到、沒被蓋住', !bad(w, x => x.n && (!x.vis || x.hide)), bad(w, x => x.n && !x.vis) + ' / ' + bad(w, x => x.hide));
  await p.click('#gdBtn'); await p.click('[data-gdid="new"]'); for(let i = 0; i < 4; i++) await p.click('[data-gd="1"]'); await wait(200); await p.screenshot({path: path.join(TMP, 'm2.png')});
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); console.log(TMP); await T.browser.close(); end();
})().catch(e => { console.log('Error', e.stack.slice(0, 900)); process.exit(1); });
