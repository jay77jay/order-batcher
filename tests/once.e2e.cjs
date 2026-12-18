// 每張單只進出庫單一次（v1.95）：超商等託運單、資料不齊不放、補寄時才放；託運單號自動回到換補貨。執行：node once.e2e.cjs [yc|sg]
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const SYS = process.argv[2] === 'sg' ? 'sg' : 'yc', TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'once-'));
const H = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','收件人Email','付款方式','物流方式','訂單備註','訂單金額','發票抬頭','統一編號','商品編號','商品名稱','數量','小計','單位','明細備註'];
const row = (id, name, ph, ship, store = '', note = '') => [id, '2026-12-10', name, ph, `台北市測試路${id}號`, store, `${id}@x.com`, '', ship, note, '', '', '', 'UE54', '一組(書+戰術版)', 1, '', '', ''];
const SEV = i => `7-11,測${i}門市,${100000 + i}`;
const file = (n, rows, head = H) => book(path.join(TMP, n), [['工作表1', [head, ...rows]]]);
// 7-11 交貨便 HTML：一張一格，印寄貨訂單編號和服務代碼
const label = (n, L) => { const f = path.join(TMP, n); fs.writeFileSync(f, `<html><head></head><body>${L.map(([id, code, nm]) => `<div><div class="div_frame">統一超商 交貨便 ${code ? `交貨便服務代碼：${code}` : ''} 寄貨訂單編號：${id} 取件人：${nm}</div></div>`).join('')}</body></html>`); return f; };
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob();
  const load = async f => { await page.bringToFront(); await page.setInputFiles('#file', f); await page.waitForTimeout(2000); };
  const cfg = () => page.evaluate(sys => { setMode('project', true); document.querySelector(`input[name="outSys"][value="${sys}"]`).click(); [['#cvsSender', '吳測試'], ['#cvsPhone', '0966000000'], ['#cvsMail', 'a@b.com'], ['#cvsValue', '1000'], ['#sender', '測試寄件'], ['#sgShipVia', '宅配']].forEach(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); $(k).dispatchEvent(new Event('change', {bubbles: true})); }); group(); }, SYS);
  const dl = async sel => { const got = [], h = d => got.push(d); page.on('download', h); page.notes.length = 0; await page.evaluate(s => document.querySelector(s).click(), sel); for(let i = 0; i < 80 && !got.length; i++) await page.waitForTimeout(100); await page.waitForTimeout(700); page.off('download', h);
    const out = []; let k = 0; for(const d of got){ const f = path.join(TMP, `${Date.now()}_${k++}_${d.suggestedFilename()}`); await d.saveAs(f);
      const push = (name, buf) => { const wb = XLSX.read(buf, {type: 'buffer'}); out.push({name, rows: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''})}); };
      if(/\.zip$/.test(f)){ const z = await require('jszip').loadAsync(fs.readFileSync(f)); for(const e of Object.values(z.files)) push(e.name, await e.async('nodebuffer')); } else push(d.suggestedFilename(), fs.readFileSync(f)); } return out; };
  const names = fs => fs.flatMap(f => f.rows.slice(1)).map(r => r.join('|').match(/(宅|七|新|補)\d/g)).filter(Boolean).map(m => m[0]).sort().join();
  const said = () => page.notes.join('\n');
  const tab = async t => { await page.evaluate(t => { activeTab = t; group(); }, t); await page.waitForTimeout(200); };
  const up = async f => { await tab('wb'); await page.setInputFiles('#wbFile', f); await page.waitForTimeout(700); };
  const cases = async () => { await page.waitForTimeout(700); const a = await T.as(); await a.waitForTimeout(300); const r = await a.evaluate(() => ({c: Object.fromEntries(DB.cases.map(c => [c.orderNo, {st: stLabel(c), trk: (c.tasks || []).map(t => t.tracking).filter(Boolean).join()}])), text: document.querySelector('#s-cases').innerText})); await a.close(); return r; };

  // ---- 原專案：宅配 3、7-11 5 ----
  await load(file('原專案.xlsx', [1, 2, 3].map(i => row('H' + i, '宅' + i, '091210000' + i, '宅配')).concat([1, 2, 3, 4, 5].map(i => row('AAT00' + i, '七' + i, '095520000' + i, '7-11', SEV(i)))))); await cfg();
  let f = await dl('#dlSg');
  ok('還沒上傳託運單：出庫單只有宅配', names(f) === '宅1,宅2,宅3', names(f));
  ok('畫面說明超商 5 單還在等託運單', /5 單/.test(said()) && /託運單/.test(said()), said());
  f = await dl('#dlSev'); ok('超商上傳檔照常 5 單', names(f) === '七1,七2,七3,七4,七5', names(f));
  await up(label('a.html', [['AAT001', 'F12345670001', '七1'], ['AAT002', 'F12345670002', '七2'], ['AAT003', 'F12345670003', '七3']]));
  let w = await page.locator('#panel-wb').innerText();
  ok('一次列出沒有託運單的 2 單', /AAT004/.test(w.split('沒有託運單的訂單（2')[1] || '') && /AAT005/.test(w.split('沒有託運單的訂單（2')[1] || ''), w.slice(0, 500));
  // 官網成功報表已經有單號、只是 PDF 沒比對到的：不能列進「一次標記」
  await page.evaluate(() => { state.wbGot = {...state.wbGot, AAT005: {t: 'F00000000005'}}; wbRefresh(); });
  ok('已經有單號的不列進一次標記', await page.locator('[data-wbmiss]').count() === 1 && /已經有單號/.test(await page.locator('#panel-wb').innerText()));
  await page.evaluate(() => { delete state.wbGot.AAT005; wbRefresh(); });
  await page.locator('[data-wbmiss]').nth(1).uncheck(); await page.click('#wbMissAll'); await page.waitForTimeout(900);
  f = await dl('#dlSg');
  ok('第二次只放有託運單的超商，不重複放宅配', names(f) === '七1,七2,七3', names(f));
  ok('挑出來的那張（T5）繼續等', /1 單/.test(said()) && /資料不齊/.test(said()), said());
  let c = await cases(); ok('標記的 T4 自動建案件', c.c.AAT004 && c.c.AAT004.st === '待客戶回覆' && !c.c.AAT005, JSON.stringify(c.c));
  ok('換補貨寫出暫存區有幾包、是什麼', /暫存區還有 1 包/.test(c.text) && /一組\(書\+戰術版\)×1/.test(c.text), c.text.slice(0, 600));
  f = await dl('#dlSg'); ok('沒有新的單時，可以重新下載同一批', names(f) === '七1,七2,七3,宅1,宅2,宅3' && /下載過/.test(said()), names(f) + said());

  // ---- 補單：T4 改宅配＋T5 沒有建過案件、當新單；新1 新單 ----
  await load(file('補單.xlsx', [row('AAT004', '七4', '0955200004', '宅配', '', '請小心'), row('N1', '新1', '0912888881', '宅配')])); await cfg();
  f = await dl('#dlSg');
  const line = f.flatMap(x => x.rows).map(r => r.join('|')).find(r => /七4/.test(r)) || '';
  ok('補寄和新單一起放進出庫單', names(f) === '七4,新1', names(f));
  ok('備註寫補哪個專案第幾單，原本的備註也在', /補 原專案 第 \d+ 單/.test(line) && /請小心/.test(line), line);
  const hct = await dl('#dlHct'); ok('物流上傳檔也有補寄和新單', names(hct) === '七4,新1', names(hct));
  c = await cases(); ok('下載上傳檔後案件變補寄出貨中', c.c.AAT004.st === '補寄出貨中', JSON.stringify(c.c));
  const seeds = await page.evaluate(() => JSON.stringify(seedRounds().flatMap(r => r.orders.map(o => o.name)))); ok('播種只有新單', seeds === '["新1"]', seeds);
  // 宅配：上傳「訂單編號＋託運單號」對照表就能帶回單號
  await up(file('宅配單號.xlsx', [['AAT004', '8812345675']], ['訂單編號', '託運單號']));
  c = await cases(); ok('託運單號自動回到換補貨，案件變已補寄', c.c.AAT004.st === '已補寄' && c.c.AAT004.trk === '8812345675', JSON.stringify(c.c));
  ok('暫存區清空', !/暫存區還有/.test(c.text), c.text.slice(0, 300));

  // ---- 已補寄的又出現：預設不出，選了才出 ----
  await load(file('又來.xlsx', [row('AAT004', '七4', '0955200004', '宅配'), row('N9', '新9', '0912888889', '宅配')]));
  const al = await page.locator('#dupBox').innerText(); ok('已補寄的又出現：要選才出（v1.96）', /AAT004/.test(al) && /已經補寄過/.test(al) && await page.evaluate(() => state.result.orders.get('AAT004').held && !state.result.orders.get('N9').held), al.slice(0, 400));

  // ---- 舊案件（沒有記錄有沒有進過出庫單）：當成已經扣過 ----
  let a = await T.as(); await a.evaluate(async () => { const p = DB.projects[0]; const c = makeCase({pid: p.id, orderNo: 'AAT001', type: '資料不齊', typeLabel: '門市查不到', sourceKey: 'ob|' + p.obIds[0] + '|AAT001', obSeq: 4}); DB.cases.push(c); await saveMainNow(); }); await a.close();
  await load(file('補單2.xlsx', [row('AAT001', '七1', '0955200001', '7-11', SEV(1)), row('N2', '新2', '0912888882', '宅配')])); await cfg();
  f = await dl('#dlSg'); ok('第一次已經進過出庫單的：不再放，畫面有說', names(f) === '新2' && /已經進過出庫單/.test(said()), names(f) + said());
  await dl('#dlSev'); await up(label('b.html', [['AAT001', '', '七1']]));
  w = await page.locator('#panel-wb').innerText(); ok('讀不到單號：列出來讓人填', /讀不到託運單號/.test(w) && await page.locator('[data-wbtrk]').count() === 1, w.slice(0, 400));
  await page.locator('[data-wbtrk]').fill('F99999990001'); await page.locator('[data-wbtrk]').press('Enter'); await page.waitForTimeout(500);
  c = await cases(); ok('手動填的單號回到換補貨', c.c.AAT001.st === '已補寄' && c.c.AAT001.trk === 'F99999990001', JSON.stringify(c.c));

  // ---- 平台已經建好單（訂單檔有託運單號）：不用等 ----
  await load(file('平台.xlsx', [[...row('P1', '七8', '0955200018', '7-11', SEV(8)), 'TW265009781234']], [...H, '包裹查詢號碼'])); await cfg();
  f = await dl('#dlSg'); ok('平台已建好的超商單不用等託運單', names(f) === '七8', names(f) + said());
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
