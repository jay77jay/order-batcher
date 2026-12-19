// v2.05 第四輪：更換訂單檔（E1–E3）、購買人／收件人（E4）、宅配缺地址走資料不齊（E5）、刪除後重新匯入（E6）。執行：cd tests && node round4.e2e.cjs
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'round4-'));

function noviceRows(o = {}){
  const rows = [['訂單號碼', '收件人姓名', '收件人手機', '送貨地址', '商品名稱', '商品數量', '送貨方式']];
  let n = 0; const add = (its, x = {}) => { n++; const id = 'A' + (1000 + n);
    its.forEach(([nm, q]) => rows.push([x.id ?? id, '陳' + n, x.ph ?? ('09' + (20000000 + n)), x.ad ?? ('台北市信義區松仁路' + n + '號'), nm, q, x.ship ?? '宅配'])); };
  for(let i = 0; i < 30; i++) add([['T恤 黑 M', 1]]);
  for(let i = 0; i < 20; i++) add([['毛巾', 1], ['貼紙', 1]]);
  const its = ['海報', '帽子', '徽章', '馬克杯', '托特包', '明信片'];
  for(let i = 0; i < 40; i++) add([[its[i % 6], 1], [its[(i + 2) % 6], 1 + (i % 2)]], {ship: i % 3 ? '宅配' : '7-11'});
  add([['海報', 1]], {ph: 912345678}); add([['海報', 1]], {ph: '0912-345-678'}); add([['海報', 1]], {ph: '02-2345678'});
  add([['帽子', 1]], {ad: o.fixAddr ? '台北市信義區補好路94號' : ''}); add([['帽子', '2個']]); add([['帽子', 0]]); add([['徽章', 1]], {id: ''});
  return rows;
}
function cvsRows(){
  const rows = [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '數量', '物流方式', '取件門市']];
  let n = 0; const add = (it, ship, o = {}) => { n++; rows.push(['C' + (100 + n), o.nm ?? ('黃' + n), o.ph ?? ('09330000' + String(n).padStart(2, '0')), o.ad ?? (ship === '宅配' ? '新北市汐止區大同路' + n + '號' : ''), it, 1, ship, o.st ?? (ship === '宅配' ? '' : ship === '7-11' ? '新工建門市(184841)' : '全家汐止長虹店 050487')]); };
  for(let i = 0; i < 8; i++) add('海報', '7-11'); for(let i = 0; i < 8; i++) add('海報', '全家'); for(let i = 0; i < 8; i++) add('海報', '宅配');
  add('海報', '7-11', {st: ''}); add('海報', '全家', {nm: '歐陽娜娜美'}); add('海報', '7-11', {ph: ''});
  add('海報', '宅配', {ad: '汐止區大同路99號'}); add('海報', '宅配', {ad: '台中市南屯區公益路二段1號'});
  return rows;
}
const NOV = noviceRows(), ids = r => r[0];
const F = {
  novice: book(path.join(TMP, 'novice.xlsx'), [['訂單', NOV]]),
  fixed: book(path.join(TMP, 'r1_fixed.xlsx'), [['訂單', noviceRows({fixAddr: true})]]),
  cancel2: book(path.join(TMP, 'r2_cancel.xlsx'), [['訂單', NOV.filter(r => !['A1001', 'A1002'].includes(ids(r)))]]),
  half: book(path.join(TMP, 'r7_half.xlsx'), [['訂單', NOV.filter((r, i) => i === 0 || (/^A1\d{3}$/.test(ids(r)) && +ids(r).slice(1) <= 1050))]]),
  cvs: book(path.join(TMP, 'cvs.xlsx'), [['訂單', cvsRows()]]),
  empty: book(path.join(TMP, 'empty.xlsx'), [['S', [[]]]]),
  headonly: book(path.join(TMP, 'headonly.xlsx'), [['S', [NOV[0]]]]),
  nm_a: book(path.join(TMP, 'nm_a.xlsx'), [['S', [['訂單編號', '訂購人姓名', '收件人姓名', '收件人電話', '收件人地址', '商品名稱', '數量'], ['N1', '買一', '收一', '0912345678', '台北市1號', '海報', 1], ['N2', '買二', '收二', '0912345679', '台北市2號', '海報', 1]]]]),
  nm_b: book(path.join(TMP, 'nm_b.xlsx'), [['S', [['訂單編號', '訂購人姓名', '訂購人電話', '收件人地址', '商品名稱', '數量'], ['N1', '買一', '0912345678', '台北市1號', '海報', 1], ['N2', '買二', '0912345679', '台北市2號', '海報', 1]]]]),
  nm_c: book(path.join(TMP, 'nm_c.xlsx'), [['S', [['訂單編號', '購買人', '姓名', '電話', '地址', '商品名稱', '數量'], ['N1', '買一', '收一', '0912345678', '台北市1號', '海報', 1], ['N2', '買二', '收二', '0912345679', '台北市2號', '海報', 1]]]]),
};
F.fake = path.join(TMP, 'fake.xlsx'); fs.writeFileSync(F.fake, 'this is not excel');

async function redCells(u8){   // 第一個工作表裡紅字（C00000）的儲存格（同 cvs.e2e.cjs）
  const z = await require('jszip').loadAsync(u8), st = await z.file('xl/styles.xml').async('string');
  const fonts = [...(st.match(/<fonts[^>]*>([\s\S]*?)<\/fonts>/) || ['', ''])[1].matchAll(/<font>[\s\S]*?<\/font>|<font\/>/g)].map(m => /C00000/i.test(m[0]));
  const xfs = [...(st.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || ['', ''])[1].matchAll(/<xf [^>]*>/g)].map(m => fonts[+(m[0].match(/fontId="(\d+)"/) || [0, 0])[1]]);
  const sh = await z.file('xl/worksheets/sheet1.xml').async('string');
  return [...sh.matchAll(/<c r="([A-Z]+\d+)"[^>]*? s="(\d+)"/g)].filter(m => xfs[+m[2]]).map(m => m[1]);
}
(async () => {
  const {ok, end} = checker(), ERRS = [];
  const page = async T => { const p = await T.ob(); await p.waitForTimeout(700); return p; };
  const load = async (p, f, ms = 2000) => { await p.setInputFiles('#file', f); await p.waitForTimeout(ms); };
  const replace = async (p, f, ms = 2500) => { await p.setInputFiles('#replaceFile', f); await p.waitForTimeout(ms); };
  const must = p => p.evaluate(() => { const e = document.querySelector('#checklist .ck-must'); return e ? e.innerText : ''; });
  const warn = p => p.evaluate(() => { const e = document.querySelector('#checklist .ck-warn'); return e ? e.innerText : ''; });
  const set = (p, k, v) => p.evaluate(([k, v]) => { const e = $(k); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }, [k, v]);
  const setup = async p => { await p.evaluate(() => document.querySelector('input[name="outSys"][value="sg"]').click()); for(const [k, v] of [['#sender', '易方物流'], ['#cvsSender', '易方物流'], ['#cvsPhone', '0912345678']]) await set(p, k, v); await p.evaluate(() => group()); await p.waitForTimeout(400); };
  const dl = async (p, sel) => { const got = [], h = d => got.push(d); p.on('download', h); await p.evaluate(s => { const e = document.querySelector(s); if(e) e.click(); }, sel);
    for(let i = 0; i < 60 && !got.length; i++) await p.waitForTimeout(100); await p.waitForTimeout(800); p.off('download', h);
    const out = []; let k = 0; for(const d of got){ const f = path.join(TMP, `${Date.now()}_${k++}.bin`); await d.saveAs(f);
      const push = (name, buf) => { try{ const wb = XLSX.read(buf, {type: 'buffer', cellStyles: true}), ws = wb.Sheets[wb.SheetNames[0]]; out.push({name, ws, buf, rows: XLSX.utils.sheet_to_json(ws, {header: 1, raw: false, defval: ''})}); }catch(e){} };
      const buf = fs.readFileSync(f), z = buf.slice(0, 2).toString() === 'PK' ? await require('jszip').loadAsync(buf) : null;
      if(z && !z.files['[Content_Types].xml']){ for(const e of Object.values(z.files)) if(!e.dir) push(e.name, await e.async('nodebuffer')); } else push(d.suggestedFilename(), buf); }
    return out; };
  const st = p => p.evaluate(() => ({n: state.result ? state.result.orders.size : null, file: state.fileBase, seq: state.result && state.result.orders.get('A1010') ? state.result.orders.get('A1010').seq : null, lock: !!state.seqLock}));
  const ask = p => p.evaluate(() => { const d = $('#askDlg'); return d && d.open ? d.innerText : ''; });
  const asCases = async T => { const a = await T.as(); await a.waitForTimeout(800); const r = await a.evaluate(() => DB.cases.filter(c => c.type === '資料不齊' && !c.cancelled).map(c => c.orderNo)); await a.close(); return r; };

  // ================= E1–E3、E5：novice 專案、已鎖定 =================
  {
    const T = await open(), p = await page(T);
    await load(p, F.novice); await setup(p);
    // E5 宅配缺地址＝資料不齊
    let w = await warn(p);
    ok('E5 A1094 列在資料不齊（🟡，跟超商一樣）', /資料不齊/.test(w) && /A1094|單序/.test(w) && !/A1094/.test(await must(p)), w);
    const f = await dl(p, '#dlHct');
    const main = f.filter(x => !/待修正/.test(x.name)), fix = f.find(x => /待修正/.test(x.name));
    ok('E5 新竹上傳檔不含 A1094', main.length && !main.some(x => x.rows.some(r => r.includes('A1094'))), f.map(x => x.name).join());
    const red = fix ? await redCells(fix.buf) : [], fi = fix ? fix.rows.findIndex(r => r.includes('A1094')) : -1;
    ok('E5 另外下載新竹格式的待修正檔，有 A1094、地址格子紅字', !!fix && fi > 0 && fix.rows[0].join() === fix.rows[0].join() && /收件人地址/.test(fix.rows[0].join()) && red.includes('D' + (fi + 1)), `${fix ? fix.name : 'none'} red=${red}`);
    const pk = await p.evaluate(() => { const bad = cvsBadMap(), b = bad.get('A1094'), seg = probSegs(), k = probKey(bad, seg), mine = [...state.result.orders.values()].filter(o => !o.held && o.seq != null && seg.get(o.id) === seg.get('A1094'));
      mine.sort((a, c) => { const x = k(a), y = k(c); for(let i = 0; i < 3; i++) if(x[i] !== y[i]) return x[i] - y[i]; return 0; });
      return {why: b ? [].concat(b.why).join() : '', last: mine.length ? mine[mine.length - 1].id : '', n: mine.length, stick: probList().map(x => x.o.id), sg: sgPick().n.bad.map(o => o.id)}; });
    ok('E5 原因寫「缺收件地址」', /缺收件地址/.test(pk.why), JSON.stringify(pk));
    ok('E5 排在所屬批次（段落）最後', pk.last === 'A1094' && pk.n > 1, JSON.stringify(pk));
    ok('E5 資料不齊貼紙有 A1094', pk.stick.includes('A1094'), JSON.stringify(pk.stick));
    ok('E5 SG 出庫單照超商資料不齊：先不放', pk.sg.includes('A1094'), JSON.stringify(pk.sg));
    await p.waitForTimeout(1200);
    ok('E5 鎖定後自動建到換補貨（資料不齊）', (await asCases(T)).includes('A1094'));
    await p.bringToFront();
    const before = await st(p);
    // E1 空白／壞掉的檔
    for(const [k, file] of [['empty', F.empty], ['fake', F.fake]]){
      p.notes.length = 0; await replace(p, file);
      const after = await st(p);
      ok(`E1 換成 ${k}：訂單、單序、檔名都沒變`, JSON.stringify(after) === JSON.stringify(before), `${JSON.stringify(before)} → ${JSON.stringify(after)}`);
      ok(`E1 換成 ${k}：說「沒有更換」「原本的訂單還在」`, p.notes.some(x => /沒有更換/.test(x) && /原本的訂單還在/.test(x)), JSON.stringify(p.notes));
    }
    // 只有表頭（讀得出表頭、讀不出訂單）：確定更換後也不會清掉原本的訂單
    p.notes.length = 0; await replace(p, F.headonly, 1500);
    if(await ask(p)){ await p.evaluate(() => $('#askYes').click()); await p.waitForTimeout(2500); }
    ok('E1 只有表頭的檔：換了也讀不到訂單 → 原本的訂單還在', JSON.stringify(await st(p)) === JSON.stringify(before) && p.notes.some(x => /沒有更換/.test(x)), JSON.stringify(await st(p)) + JSON.stringify(p.notes));
    await p.reload(); await p.waitForTimeout(2500);
    ok('E1 重新整理後也一樣', JSON.stringify(await st(p)) === JSON.stringify(before), JSON.stringify(await st(p)));
    // E2 選錯客戶的檔
    p.notes.length = 0; await replace(p, F.cvs, 1500);
    const a2 = await ask(p);
    ok('E2 換成別家的檔：警告相同訂單編號 0 張', /相同的訂單編號 0 張/.test(a2) && /選錯檔/.test(a2), a2 + JSON.stringify(p.notes));
    ok('E2 預設按鈕是取消', await p.evaluate(() => document.activeElement && document.activeElement.id === 'askNo'));
    await p.evaluate(() => $('#askNo').click()); await p.waitForTimeout(1200);
    ok('E2 按取消什麼都沒變', JSON.stringify(await st(p)) === JSON.stringify(before), JSON.stringify(await st(p)));
    // E3 少了鎖定的單：r2 取消 2 單
    p.notes.length = 0; await replace(p, F.cancel2);
    ok('E3 r2 不跳選錯檔警告', !(await ask(p)));
    const c2 = p.notes.find(x => /要把「/.test(x)) || '';
    // v2.06：沒單號的單用列號編號，前面刪了列，編號就變了，也算少了（確認視窗和 🔴 用同一個函式，張數一樣）
    ok('E3 r2 確認視窗列出少了的單（A1001、A1002）', /少了 \d+ 張/.test(c2) && /A1001/.test(c2) && /A1002/.test(c2) && /客戶取消/.test(c2), c2);
    let m = await must(p);
    ok('E3 換掉後 🔴 列出單序和編號、提醒到官網取消', /A1001/.test(m) && /物流官網取消/.test(m), m);
    await p.evaluate(() => $('#goneOk').click()); await p.waitForTimeout(800);
    ok('E3 按「確認已處理」後消失', !/物流官網取消/.test(await must(p)));
    await p.reload(); await p.waitForTimeout(2500);
    ok('E3 重新整理後仍然消失（記在專案裡）', !/物流官網取消/.test(await must(p)));
    // E3 half：少 46 張
    p.notes.length = 0; await replace(p, F.half);
    const ch = p.notes.find(x => /要把「/.test(x)) || '';
    ok('E3 r7_half 確認視窗列出少了的張數與前 10 張（單序＋編號）', /4\d 張/.test(ch) && (ch.match(/單序\d+ A10\d\d/g) || []).length === 10 && /客戶取消/.test(ch), ch);
    m = await must(p);
    ok('E3 r7_half 換掉後是 🔴', /物流官網取消/.test(m), m);
    // E5 補好地址 → 更換訂單檔 → 補印（r1）
    p.notes.length = 0; await replace(p, F.fixed);
    ok('E2 r1 不跳選錯檔警告', !(await ask(p)));
    ok('E5 補好地址換檔後：A1094 在要補印的上傳檔、不再是資料不齊', await p.evaluate(() => phoneReady().some(o => o.id === 'A1094') && !cvsBadMap().has('A1094')));
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= E4 購買人／收件人 =================
  {
    const T = await open(), p = await page(T);
    const mp = () => p.evaluate(() => Object.fromEntries(['name', 'phone', 'addr'].map(k => [k, state.map[k] >= 0 ? state.headers[state.map[k]] : ''])));
    await load(p, F.nm_a); let m = await mp();
    ok('E4 nm_a：收件人欄位都對', m.name === '收件人姓名' && m.phone === '收件人電話' && m.addr === '收件人地址', JSON.stringify(m));
    ok('E4 nm_a：沒有購買人提醒', !/可能是購買人/.test(await warn(p)));
    await load(p, F.nm_b); m = await mp();
    ok('E4 nm_b：收件人電話不會對到「訂購人電話」', m.phone === '' && m.name === '', JSON.stringify(m));
    ok('E4 nm_b：🔴 收件人沒對應', /收件人欄沒有對應到/.test(await must(p)), await must(p));
    await load(p, F.nm_c); m = await mp();
    ok('E4 nm_c：🟡「姓名」「電話」可能是購買人', /可能是購買人/.test(await warn(p)) && m.name === '姓名', JSON.stringify(m) + await warn(p));
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= E6 刪除後重新匯入同一份檔 =================
  {
    const T = await open(), p = await page(T);
    const pos = () => p.evaluate(() => Object.fromEntries(['C125', 'C126', 'C127'].map(id => { const o = state.result.orders.get(id); return [id, `${o.batch || '散單'}#${o.seq}`]; })));
    await load(p, F.cvs); await setup(p);
    const first = await pos();
    await dl(p, '#dlSev'); await p.waitForTimeout(1200);
    const n1 = (await asCases(T)).length; await p.bringToFront();
    await p.evaluate(() => $('#projDelete').click()); await p.waitForTimeout(2500);
    await load(p, F.cvs, 3000);
    const q = await ask(p);
    ok('E6 重新匯入同一份檔：先問是重新匯入還是補單', /重新匯入/.test(q) && /補單/.test(q) && /cvs/.test(q), q);
    await p.evaluate(() => $('#askNo').click()); await p.waitForTimeout(1500);
    await setup(p);
    ok('E6 選重新匯入：資料不齊仍在原批', JSON.stringify(await pos()) === JSON.stringify(first), JSON.stringify(await pos()) + ' vs ' + JSON.stringify(first));
    ok('E6 選重新匯入：記在專案', await p.evaluate(() => state.mkOff === true));
    await dl(p, '#dlSev'); await p.waitForTimeout(1500);
    const c2 = await asCases(T);
    ok('E6 再下載：換補貨案件不重複新建', c2.length === n1 && n1 > 0, `${n1} → ${c2.length} ${c2.join()}`);
    ERRS.push(...T.errs); await T.browser.close();
  }
  ok('沒有頁面錯誤', !ERRS.length, ERRS.join('\n'));
  end();
})().catch(e => { console.error(e); process.exit(1); });
