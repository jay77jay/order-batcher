// v2.03 新手測試問題（B1–B8）回歸測試：程式小白會踩到的坑。執行：cd tests && node novice.e2e.cjs
// 測試檔在這裡產生（不放 xlsx 進 repo）：novice（97 張，含「送貨方式」欄、數量「2個」「0」、缺地址）、weird（表頭「顧客」）、empty、fake、title（表頭在第 4 列）
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'novice-'));

function noviceRows(shipHead = '送貨方式'){
  const rows = [['訂單號碼', '收件人姓名', '收件人手機', '送貨地址', '商品名稱', '商品數量', shipHead]];
  let n = 0; const add = (its, o = {}) => { n++; const id = 'A' + (1000 + n);
    its.forEach(([nm, q]) => rows.push([o.id ?? id, '陳' + n, o.ph ?? ('09' + (20000000 + n)), o.ad ?? ('台北市信義區松仁路' + n + '號'), nm, q, o.ship ?? '宅配'])); };
  for(let i = 0; i < 30; i++) add([['T恤 黑 M', 1]]);
  for(let i = 0; i < 20; i++) add([['毛巾', 1], ['貼紙', 1]]);
  const its = ['海報', '帽子', '徽章', '馬克杯', '托特包', '明信片'];
  for(let i = 0; i < 40; i++) add([[its[i % 6], 1], [its[(i + 2) % 6], 1 + (i % 2)]], {ship: i % 3 ? '宅配' : '7-11'});
  add([['海報', 1]], {ph: 912345678}); add([['海報', 1]], {ph: '0912-345-678'}); add([['海報', 1]], {ph: '02-2345678'});
  add([['帽子', 1]], {ad: ''});        // A1094 沒地址
  add([['帽子', '2個']]);              // A1095 數量是文字
  add([['帽子', 0]]);                  // A1096 數量 0
  add([['徽章', 1]], {id: ''});        // 沒訂單編號
  return rows;
}
const NOVICE = book(path.join(TMP, 'novice.xlsx'), [['訂單', noviceRows()]]);
const NOSHIP = book(path.join(TMP, 'noship.xlsx'), [['訂單', noviceRows('配送註記')]]);   // 物流欄名稱認不得：防呆要出現
const WEIRD = book(path.join(TMP, 'weird.xlsx'), [['S', [['單號', '顧客', '手機號碼', '收貨地址', '商品', '件數'], ['Y1', '張一', '0922222222', '高雄市1號', '帽子', 1], ['Y2', '張二', '0922222223', '高雄市2號', '帽子', 1]]]]);
const EMPTY = book(path.join(TMP, 'empty.xlsx'), [['S', [[]]]]);
const TITLE = book(path.join(TMP, 'title.xlsx'), [['S', [['某某商店 12月出貨明細'], ['匯出時間 2026/12/18'], [], ['訂單編號', '收件人', '電話', '地址', '品名', '數量'], ['X1', '林一', '0911111111', '台北市中山區1號', '海報', 1], ['X2', '林二', '0911111112', '台北市中山區2號', '海報', 1]]]]);
const FAKE = path.join(TMP, 'fake.xlsx'); fs.writeFileSync(FAKE, 'this is not excel');

(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob();
  await page.waitForTimeout(700);
  const load = async f => { await page.setInputFiles('#file', f); await page.waitForTimeout(2000);
    if(await page.evaluate(() => { const d = $('#askDlg'); return !!(d && d.open); })){ await page.evaluate(() => $('#askNo').click()); await page.waitForTimeout(800); } };   // v2.05 同一份檔再匯入會先問：選「重新匯入同一批」
  const must = () => page.evaluate(() => { const e = document.querySelector('#checklist .ck-must'); return e ? e.innerText : ''; });
  const projNames = () => page.evaluate(() => [...document.querySelectorAll('#projSel option')].map(o => o.textContent.replace(/（\d+\/\d+\/\d+）$/, '')));
  const dl = async sel => { const got = [], h = d => got.push(d); page.on('download', h); await page.evaluate(s => { const e = document.querySelector(s); if(e) e.click(); }, sel);
    for(let i = 0; i < 80 && !got.length; i++) await page.waitForTimeout(100); await page.waitForTimeout(700); page.off('download', h);
    const out = []; let k = 0; for(const d of got){ const f = path.join(TMP, `${Date.now()}_${k++}_${d.suggestedFilename()}`); await d.saveAs(f);
      const push = (name, buf) => { const wb = XLSX.read(buf, {type: 'buffer'}); out.push({name, rows: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''})}); };
      const buf = fs.readFileSync(f), z = buf.slice(0, 2).toString() === 'PK' ? await require('jszip').loadAsync(buf) : null;
      if(z && !z.files['[Content_Types].xml']){ for(const e of Object.values(z.files)) if(!e.dir) push(e.name, await e.async('nodebuffer')); } else push(d.suggestedFilename(), buf); }
    return out; };
  const cells = fs => fs.flatMap(f => f.rows.slice(1)).map(r => r.join('|')).join('\n');
  const warn = () => page.evaluate(() => { const e = document.querySelector('#checklist .ck-warn'); return e ? e.innerText : ''; });
  const upOnly = fs => fs.filter(f => !/待修正/.test(f.name));   // v2.05 下載新竹時一起下載的缺地址待修正檔不算

  // ---------- B1 送貨方式 ----------
  await load(NOVICE);
  const b1 = await page.evaluate(() => ({col: state.headers[state.map.ship] || '', sev: [...state.result.orders.values()].filter(o => o.shipName === '7-11').length}));
  ok('B1 物流方式自動對應「送貨方式」', b1.col === '送貨方式', JSON.stringify(b1));
  ok('B1 7-11 的 14 張被認成 7-11', b1.sev === 14, JSON.stringify(b1));
  // ---------- B2 數量無法辨識 ----------
  const b2 = await page.evaluate(() => { const O = state.parsed.orders; return {a95: O.has('A1095') ? O.get('A1095').items.get('帽子') : null, a96: O.has('A1096')}; });
  ok('B2「2個」那張單有出現、數量 2', b2.a95 === 2, JSON.stringify(b2));
  ok('B2 數量 0 那張不出貨', b2.a96 === false, JSON.stringify(b2));
  let m = await must();
  ok('B2 🔴 寫出不會出貨的訂單編號 A1096', /A1096/.test(m) && /數量/.test(m), m);
  ok('B2「2個」不在 🔴', !/A1095/.test(m), m);
  // ---------- B3 宅配缺地址 ----------
  ok('B3 缺地址的 A1094 列在資料不齊（v2.05 改成跟超商一樣 🟡）', /A1094/.test(await warn()) && /缺收件地址/.test(await warn()), await warn());
  await page.evaluate(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '易方物流'; $('#sender').dispatchEvent(new Event('input', {bubbles: true})); $('#sender').dispatchEvent(new Event('change', {bubbles: true})); group(); });
  await page.waitForTimeout(500);
  ok('B5 下載前未鎖定', await page.evaluate(() => !state.seqLock));
  page.notes.length = 0;
  let f = await dl('#dlHct'), all = cells(upOnly(f));
  ok('B3 新竹上傳檔有其他宅配單', /陳1\|/.test(all) && /陳93\|/.test(all), all.slice(0, 200));
  ok('B3 新竹上傳檔不含缺地址的 A1094（陳94）', !/陳94\|/.test(all));
  ok('B1 新竹上傳檔不含 7-11 單（陳51）', !/陳51\|/.test(all));
  const lockNote = page.notes.filter(x => /單序已鎖定/.test(x));
  ok('B5 第一次下載有「單序已鎖定」提示', lockNote.length === 1 && /解除鎖定/.test(lockNote[0]), JSON.stringify(page.notes));
  ok('B3 缺地址的單仍有單序（照常包貨）', await page.evaluate(() => state.result.orders.get('A1094').seq != null));
  ok('B3 只下載上傳檔，不附待修正檔；缺地址列在「電話檢查」（v2.42）', !f.some(x => /待修正/.test(x.name)) && await page.evaluate(() => /A1094/.test(phonePanel()) && !document.querySelector('#addrFix')));
  page.notes.length = 0;
  f = await dl('#dlHct');
  ok('B5 第二次下載不再提示鎖定', !page.notes.some(x => /單序已鎖定/.test(x)), JSON.stringify(page.notes));
  ok('B3 第二次也不含 A1094', !/陳94\|/.test(cells(upOnly(f))));
  // 補好地址 → 更換訂單檔 → 在「電話檢查」可以補印 A1094
  const fixedRows = noviceRows().map(r => r[0] === 'A1094' ? [...r.slice(0, 3), '台北市信義區補好路94號', ...r.slice(4)] : r);
  await page.setInputFiles('#replaceFile', book(path.join(TMP, 'novice_fixaddr.xlsx'), [['訂單', fixedRows]])); await page.waitForTimeout(2000);
  ok('B3 補好地址換檔後：資料不齊消失', !/缺收件地址/.test(await warn() + await must()), await warn());
  ok('B3 補好地址換檔後：A1094 列入要補印的上傳檔', await page.evaluate(() => phoneReady().map(o => o.id).join() === 'A1094'), await page.evaluate(() => phoneReady().map(o => o.id).join()));
  // ---------- B7 同名專案 ----------
  await load(NOVICE);
  let names = await projNames();
  ok('B7 匯入兩次：novice、novice（2）', names.includes('novice') && names.includes('novice（2）'), JSON.stringify(names));
  // ---------- B1 防呆：物流欄名稱認不得 ----------
  await load(NOSHIP);
  m = await must();
  ok('B1 物流欄沒對應、內容有超商：🔴 防呆', /配送註記/.test(m) && /物流方式/.test(m), m);
  // ---------- B4 收件人 ----------
  await load(WEIRD);
  const b4 = await page.evaluate(() => ({name: state.headers[state.map.name] || '', phone: state.headers[state.map.phone] || '', addr: state.headers[state.map.addr] || ''}));
  ok('B4 收件人自動對應「顧客」', b4.name === '顧客', JSON.stringify(b4));
  ok('B4 電話、地址也對到（手機號碼、收貨地址）', b4.phone === '手機號碼' && b4.addr === '收貨地址', JSON.stringify(b4));
  await page.evaluate(() => { const s = $('#map-name'); s.value = '-1'; s.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(400);
  m = await must();
  ok('B4 有電話地址卻沒對應收件人：🔴', /收件人/.test(m), m);
  // ---------- B6 選錯檔 ----------
  const before = await projNames(), cur = await page.evaluate(() => state.projectName);
  page.notes.length = 0;
  await load(EMPTY);
  ok('B6 空白檔不建立專案', JSON.stringify(await projNames()) === JSON.stringify(before), JSON.stringify(await projNames()));
  ok('B6 空白檔：畫面停在原本的專案', await page.evaluate(() => state.projectName) === cur);
  ok('B6 空白檔有說明', page.notes.some(x => /空白|沒有資料/.test(x)), JSON.stringify(page.notes));
  page.notes.length = 0;
  await load(FAKE);
  ok('B6 假的 xlsx 不建立專案', JSON.stringify(await projNames()) === JSON.stringify(before), JSON.stringify(await projNames()));
  const fakeMsg = page.notes.join('\n') + await page.locator('#result').innerText();
  ok('B6 假的 xlsx 不叫人去欄位對應', /不是 Excel/.test(fakeMsg) && !/欄位對應/.test(page.notes.join('\n')), page.notes.join('\n'));
  // 有資料、只是表頭認不得：不建立專案，但提示條有按鈕可以硬用（建立後手動對應欄位）
  const ODD = book(path.join(TMP, 'odd.xlsx'), [['S', [['編碼', '貨品描述', '件'], ['Z1', '帽子', 1]]]]);
  await load(ODD);
  ok('B6 表頭認不得：先不建立專案', JSON.stringify(await projNames()) === JSON.stringify(before));
  await page.locator('#noticeBox button:has-text("這真的是訂單檔")').click(); await page.waitForTimeout(1500);
  ok('B6 按「這真的是訂單檔」才建立專案', (await projNames()).includes('odd') && await page.evaluate(() => state.projectName === 'odd' && !$('#mapPanel').hidden));
  await load(TITLE);
  ok('B6 表頭在第 4 列的檔照常匯入', await page.evaluate(() => state.parsed && state.parsed.orders.size === 2) && (await projNames()).includes('title'));
  // 第一次用（沒有任何專案）選到空白檔：不建立專案
  {
    const T2 = await open(), p2 = await T2.ob(); await p2.waitForTimeout(700);
    await p2.setInputFiles('#file', EMPTY); await p2.waitForTimeout(1500);
    ok('B6 沒有專案時選到空白檔：不建立專案', await p2.evaluate(async () => !state.projectId && (await dbAll()).length === 0));
    await T2.browser.close();
  }
  // ---------- B8 手機版 ----------
  {
    const T3 = await open(), p3 = await T3.ob(); await p3.setViewportSize({width: 390, height: 844}); await p3.waitForTimeout(700);
    await p3.setInputFiles('#file', NOVICE); await p3.waitForTimeout(2000);
    await p3.evaluate(() => scrollTo(0, 0));
    const r = await p3.evaluate(() => { const e = document.querySelector('#mustTop'); if(!e) return null; const b = e.getBoundingClientRect(); return {top: b.top, h: b.height, vis: getComputedStyle(e).display !== 'none', text: e.innerText}; });
    ok('B8 390px：第一個畫面看得到 🔴 數量', r && r.vis && r.h > 0 && r.top >= 0 && r.top + r.h <= 844 && /🔴/.test(r.text) && /\d+ 項/.test(r.text), JSON.stringify(r));
    await p3.click('#mustTop'); await p3.waitForTimeout(500);
    ok('B8 點了會跳到出貨前檢查', await p3.evaluate(() => { const b = document.querySelector('#checklist').getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }));
    const side = await p3.evaluate(() => document.querySelector('[data-go="tab:wb"]').parentElement.innerText);
    ok('B8 窄螢幕說明寫「下方」不寫「右邊」', /下方/.test(side) && !/右邊/.test(side), side);
    await p3.setViewportSize({width: 1400, height: 900}); await p3.waitForTimeout(300);
    const wide = await p3.evaluate(() => ({top: getComputedStyle(document.querySelector('#mustTop')).display, side: document.querySelector('[data-go="tab:wb"]').parentElement.innerText}));
    ok('B8 寬螢幕不顯示頂端摘要、照舊寫「右邊」', wide.top === 'none' && /右邊/.test(wide.side), JSON.stringify(wide));
    await T3.browser.close();
  }
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
