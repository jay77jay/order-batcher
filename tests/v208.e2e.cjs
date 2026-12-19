// v2.08 第六輪直覺操作：I1 鎖定後改「每個檔案幾單」不影響已鎖定的分檔；I2 下載過出庫單後切換出庫系統要確認；I3 到貨數字沒套用就離開要提醒；
// I4 專案出貨不展開就看得到分輪出貨；I5 還沒到貨時下載鈕說原因；I6 開錯下一輪可以取消。執行：cd tests && node v208.e2e.cjs
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const JSZip = require('jszip');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v208-'));
function gen(N){   // 同 /home/claude/pm/gen.cjs（固定亂數、60 SKU）
  let s = 20261219; const R = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, K = 60;
  const NM = k => `（${k}）商品${String(k).padStart(2, '0')}`, SK = k => `SKU-${String(k).padStart(2, '0')}`;
  const w = []; for(let k = 1; k <= K; k++) w.push(1 / Math.pow(k, 0.9)); const W = w.reduce((a, b) => a + b);
  const pick = () => { let r = R() * W; for(let k = 0; k < K; k++){ r -= w[k]; if(r <= 0) return k + 1; } return K; };
  const rows = [['訂單編號', '下單時間', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量']];
  for(let i = 1; i <= N; i++){ const id = 'PM' + String(i).padStart(6, '0'), r = R(), n = r < .4 ? 1 : r < .7 ? 2 : r < .9 ? 3 : 4, set = new Set(); while(set.size < n) set.add(pick());
    const t = new Date(Date.UTC(2026, 10, 1) + i * 137000).toISOString().replace('T', ' ').slice(0, 19);
    for(const k of set){ const q = R() < .15 ? 2 : 1; rows.push([id, t, '客' + i, '09' + String(10000000 + i).padStart(8, '0'), ['台北市', '新北市', '台中市', '高雄市'][i % 4] + '中山路' + i + '號', SK(k), NM(k), q]); } }
  return book(path.join(TMP, `orders${N}.xlsx`), [['訂單', rows]]);
}
const ORD = gen(300);

(async () => {
  const {ok, end} = checker(), ERRS = [];
  const files = async (p, sel) => { const got = [], h = d => got.push(d); p.on('download', h); await p.evaluate(s => document.querySelector(s).click(), sel); for(let i = 0; i < 80 && !got.length; i++) await p.waitForTimeout(100); await p.waitForTimeout(600); p.off('download', h);
    if(!got.length) return null; const f = path.join(TMP, 'd' + Date.now()); await got[0].saveAs(f); const buf = fs.readFileSync(f), one = b => XLSX.utils.sheet_to_json(XLSX.read(b).Sheets[XLSX.read(b).SheetNames[0]], {header: 1}).slice(1).map(r => r[0]).join(',');
    try{ const z = await JSZip.loadAsync(buf); if(!z.files['[Content_Types].xml']){ const ks = Object.keys(z.files).filter(k => /xlsx$/.test(k)).sort(); return Promise.all(ks.map(async k => one(await z.files[k].async('nodebuffer')))); } }catch(e){}
    return [one(buf)]; };
  const fill = async (p, vals) => { await p.evaluate(() => { activeTab = 'arr'; group(); }); const ins = p.locator('.mrin'), n = await ins.count(); for(let i = 0; i < n; i++) await ins.nth(i).fill(String(vals(i))); };

  // ================= 分輪出貨：I4、I5、I3、I1、I6 =================
  {
    const T = await open(), p = await T.ob(); await p.waitForTimeout(700);
    await p.setInputFiles('#file', ORD); await p.waitForTimeout(3000);
    await p.evaluate(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '易方物流'; $('#sender').dispatchEvent(new Event('input', {bubbles: true})); group(); });
    await p.click('#foldClose'); await p.waitForTimeout(300);
    // I4
    ok('I4 專案出貨：不展開就看得到「分輪出貨」勾選', await p.evaluate(() => { const e = $('#sceneMr'); return !!e && e.offsetParent !== null && state.mode === 'project'; }));
    await p.click('#sceneMr'); await p.waitForTimeout(2500);
    ok('I4 勾了就開分輪（跟批次門檻裡的同一個設定）', await p.evaluate(() => mrOn() && $('#multiRound').checked && $('#sceneMr').checked));
    // I5
    const i5 = await p.evaluate(() => ({sg: $('#dlSgNote').textContent, hct: !$('#hctNoArr').hidden && $('#hctNoArr').textContent, pub: $('#pubSeedNote').textContent, go: !!$('#mrNoArrGo') && $('#mrNoArrGo').offsetParent !== null}));
    ok('I5 還沒到貨：下載鈕寫「還沒有到貨」', /還沒有到貨/.test(i5.sg) && /還沒有到貨/.test(i5.hct || '') && /還沒有到貨/.test(i5.pub), JSON.stringify(i5));
    await p.evaluate(() => { activeTab = 'batch'; group(); });
    await p.click('#mrNoArrGo'); await p.waitForTimeout(400);
    ok('I5 點一下切到到貨分頁', await p.evaluate(() => activeTab === 'arr'));
    // I3 打了數字沒套用就重新整理
    await fill(p, i => [0, 5, 10, 20, 40, 60][i % 6]);
    let bu = null; const hd = d => { if(d.type() === 'beforeunload') bu = d.type(); }; p.on('dialog', hd);
    await p.evaluate(() => location.reload()).catch(() => {}); await p.waitForTimeout(1500);
    ok('I3 沒套用就重新整理：跳出離開提醒', bu === 'beforeunload', String(bu));
    await p.waitForTimeout(2500);   // 測試環境的提醒視窗會自動按「離開」：重新整理後再填一次
    await fill(p, i => [0, 5, 10, 20, 40, 60][i % 6]); await p.click('#mrSave'); await p.waitForTimeout(1500); bu = null;
    await p.evaluate(() => location.reload()).catch(() => {}); await p.waitForTimeout(3000);
    ok('I3 套用後重新整理：不再提醒', bu === null, String(bu));
    // I1 第 1 輪下載新竹（每檔 50）→ 改成每檔 20 → 重新下載第 1 輪
    const f1 = await files(p, '#dlHct');
    ok('前提：第 1 輪下載新竹、已鎖定', f1 && f1.length > 1 && await p.evaluate(() => !!state.rounds.list[0].lock), String(f1 && f1.length));
    p.notes.length = 0;
    await p.evaluate(() => { const e = $('#sgChunk'); e.value = '20'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(600);
    ok('I1 改每檔幾單：提示已鎖定的第 1 輪照原本每檔 50 單', p.notes.some(x => /第 1 輪/.test(x) && /50/.test(x) && /之後/.test(x)), JSON.stringify(p.notes));
    const f1b = await files(p, '#dlHct');
    ok('I1 重新下載第 1 輪：檔數、內容跟原本一樣', JSON.stringify(f1b) === JSON.stringify(f1), `${f1 && f1.length} → ${f1b && f1b.length}`);
    await p.waitForTimeout(1200); await p.reload(); await p.waitForTimeout(3000); p.off('dialog', hd);
    const f1c = await files(p, '#dlHct');
    ok('I1 重新整理後再下載第 1 輪：還是一樣', JSON.stringify(f1c) === JSON.stringify(f1), `${f1 && f1.length} → ${f1c && f1c.length}`);
    // 第 2 輪：照新的每檔 20
    await fill(p, i => [20, 30, 40, 60, 80, 100][i % 6]); await p.click('#mrSave'); await p.waitForTimeout(1500);
    const ready = await p.evaluate(() => mrReady);
    await p.click('#mrNext'); await p.waitForTimeout(2500);
    // I6 取消剛開的第 2 輪
    const s1 = await p.evaluate(() => JSON.stringify(state.rounds.list[0].lock.map));
    ok('I6 剛開第 2 輪：有「取消第 2 輪」按鈕', await p.evaluate(() => !!$('#mrCancel') && /取消第 2 輪/.test($('#mrCancel').textContent)));
    p.notes.length = 0; await p.click('#mrCancel'); await p.waitForTimeout(2000);
    ok('I6 取消前先確認', p.notes.some(x => /取消第 2 輪/.test(x) && /待貨/.test(x)), JSON.stringify(p.notes));
    ok('I6 取消後回到第 1 輪、第 1 輪不變、可再出單數一樣', await p.evaluate(([s, r]) => state.rounds.list.length === 1 && state.rounds.v === 0 && JSON.stringify(state.rounds.list[0].lock.map) === s && mrReady === r, [s1, ready]), await p.evaluate(() => [state.rounds.list.length, state.rounds.v, mrReady]) + ' ready=' + ready);
    await p.click('#mrNext'); await p.waitForTimeout(2500);
    const f2 = await files(p, '#dlHct'), rows2 = (f2 || []).map(x => x.split(',').length);
    ok('I1 第 2 輪照新的每檔 20 單', f2 && rows2.every(n => n <= 20) && rows2.some(n => n === 20), JSON.stringify(rows2));
    ok('I6 第 2 輪下載過（已鎖定）後看不到取消按鈕', await p.evaluate(() => !$('#mrCancel')));
    // I2 下載 SG 出庫單後切畇成
    await files(p, '#dlSg'); p.notes.length = 0;
    await p.evaluate(() => { const r = document.querySelector('input[name="outSys"][value="yc"]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(500);
    const a2 = await p.evaluate(() => { const d = $('#askDlg'); return d && d.open ? d.innerText : ''; });
    ok('I2 下載過 SG 出庫單後切畇成：跳確認、寫出幾張到哪一套', /已經下載過 \d+ 張出庫單/.test(a2) && /SG/.test(a2) && /各扣一次/.test(a2), a2);
    ok('I2 預設按鈕是取消', await p.evaluate(() => document.activeElement && document.activeElement.id === 'askNo'));
    await p.evaluate(() => $('#askNo').click()); await p.waitForTimeout(500);
    ok('I2 按取消維持 SG', await p.evaluate(() => state.outSys === 'sg' && document.querySelector('input[name="outSys"]:checked').value === 'sg'));
    ERRS.push(...T.errs); await T.browser.close();
  }
  // ================= 不分輪：單一鎖定也照原本分檔 =================
  {
    const T = await open(), p = await T.ob(); await p.waitForTimeout(700);
    await p.setInputFiles('#file', ORD); await p.waitForTimeout(3000);
    await p.evaluate(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '易方物流'; $('#sender').dispatchEvent(new Event('input', {bubbles: true})); group(); });
    const f1 = await files(p, '#dlHct'); p.notes.length = 0;
    await p.evaluate(() => { const e = $('#sgChunk'); e.value = '20'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(600);
    ok('I1 不分輪：改每檔幾單有提示', p.notes.some(x => /已鎖定/.test(x) && /50/.test(x)), JSON.stringify(p.notes));
    const f2 = await files(p, '#dlHct');
    ok('I1 不分輪：重新下載還是原本的分檔', JSON.stringify(f2) === JSON.stringify(f1), `${f1 && f1.length} → ${f2 && f2.length}`);
    ERRS.push(...T.errs); await T.browser.close();
  }
  ok('沒有頁面錯誤', !ERRS.length, ERRS.join('\n'));
  end();
})().catch(e => { console.error(e); process.exit(1); });
