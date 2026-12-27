// v2.27 一鍵接續：商品跟分輪專案重疊時主動問，回答兩題就設定好。全部是假資料。執行：node v227.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v227-'));
const SH = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const PH = ['訂單編號', '會員帳號', '會員姓名', '商品名稱', '票卷型態'];   // 現場領取：沒有收件人、地址、SKU、數量欄
const NM = ['(1)上衣', '(2)卡片'], C = '甲乙丙丁戊己庚辛壬癸';
const ship = (t, n = 10, nm = NM) => [SH, ...Array.from({length: n}, (_, i) => [`${t}${1000000 + i}`, '測試' + C[i], `0911${100000 + i}`, `台北市測試路${i + 1}號`, 'SKU-' + nm[i % nm.length], nm[i % nm.length], 1])];
const pick = (t, nm, tel = i => `0922${100000 + i}`) => [PH, ...Array.from({length: 10}, (_, i) => [`${t}${2000000 + i}`, tel(i), '領取' + C[i], nm[i % nm.length], '有效票'])];
(async () => {
  const T = await open(), {ok, end} = checker(), w = (p, m) => p.waitForTimeout(m);
  const imp = async (name, r) => { const p = await T.ob(); await w(p, 500); await p.setInputFiles('#file', book(path.join(TMP, name + '.xlsx'), [['單', r]])); await p.waitForFunction(() => state.result && state.projectId); await w(p, 1400); return p; };
  const vis = (p, s) => p.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, s);
  const arrive = async (p, q) => { await p.evaluate(() => { activeTab = 'arr'; group(); }); for(const i of await p.$$('.mrin')) await i.fill(String(q)); await p.click('#mrSave'); await w(p, 900); };
  const n = p => p.evaluate(() => Object.keys(lockAll() || {}).length), can = p => p.evaluate(() => state.result.orders.size - state.result.held.length);
  const pickOpt = (p, k, v) => p.check(`input[name="mrq-${k}"][value="${v}"]`), go = async (p, ms = 1500) => { await p.click('[data-mrask="go"]'); await w(p, ms); };

  const a = await imp('寄送', ship('SHIP')); ok('第一個專案：不問', !await vis(a, '#mrAsk'));
  await a.evaluate(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測'; $('#sceneMr').click(); }); await w(a, 2000); await arrive(a, 8);
  const aid = await a.evaluate(() => state.projectId);   // 到貨各 8，寄送各要 5 → 各剩 3

  const b = await imp('現場領取', pick('PICK', [NM[0], NM[1], '（9）毛巾']));
  ok('沒開分輪也會問，並說明是哪個專案', await vis(b, '#mrAsk') && /「寄送」/.test(await b.innerText('#mrAsk')) && !await b.evaluate(() => mrOn()));
  ok('沒有預先勾選，會提示檔案看起來是現場領取', await b.locator('#mrAsk input:checked').count() === 0 && /看起來是現場領取/.test(await b.innerText('#mrAsk')));
  b.notes.length = 0; await b.evaluate(() => $('#lockNow').click()); await w(b, 300); ok('沒回答不能鎖定', await n(b) === 0 && /先回答上面紅框/.test(b.notes.join()), b.notes.join());
  await b.evaluate(() => $('#dlSg').click()); await w(b, 300); ok('沒回答不能下載', await n(b) === 0, b.notes.join());
  b.notes.length = 0; await go(b, 200); ok('沒選就按套用：說明缺哪一題，什麼都沒改', /現場領取還是寄送/.test(b.notes.join()) && !await b.evaluate(() => mrOn() || state.outSys || boxOn()));
  await pickOpt(b, 'kind', 'pick'); b.notes.length = 0; await go(b, 200); ok('只答一題：請選誰先出', /誰先出/.test(b.notes.join()) && !await b.evaluate(() => mrOn()));
  await b.evaluate(() => group()); ok('畫面重畫後，已選的還在', await b.isChecked('input[name="mrq-kind"][value="pick"]'));
  await pickOpt(b, 'who', 'other'); await go(b);
  const st = await b.evaluate(() => ({os: state.outSys, m: state.mode, mr: mrOn(), box: boxOn(), sc: $('#sceneBox').checked, nm: state.headers[state.map.name], ph: state.headers[state.map.phone], sh: state.rounds && state.rounds.share, o: [...state.parsed.orders.values()].every(o => o.name && o.phone)}));
  ok('一次設定好：SG、專案、分輪、分箱、姓名電話、共用', st.os === 'sg' && st.m === 'project' && st.mr && st.box && st.sc && st.nm === '會員姓名' && st.ph === '會員帳號' && st.sh && st.sh.pid === aid && st.sh.keep === true && st.o, JSON.stringify(st));
  const did = await b.innerText('#mrDid'); ok('列出改了哪些、還缺哪個 SKU', /出庫系統/.test(did) && /會員姓名/.test(did) && /共用到貨表/.test(did) && /還有 1 個商品沒有 SKU[\s\S]*毛巾/.test(did) && !await vis(b, '#mrAsk'), did);
  ok('SKU 沿用寄送專案的', await b.evaluate(n => skuOf(n), NM[0]) === 'SKU-' + NM[0], await b.evaluate(n => skuOf(n), NM[0]));
  ok('先留給寄送：只出剩下的 6 單', await can(b) === 6, String(await can(b)));
  await b.click('#mrDidOk'); await w(b, 900); await b.reload(); await w(b, 1800); ok('重新整理後設定都在、不再問', await b.evaluate(() => mrOn() && !!state.rounds.share && boxOn() && state.headers[state.map.name] === '會員姓名') && !await vis(b, '#mrAsk') && !await vis(b, '#mrDid'));
  await b.evaluate(() => $('#lockNow').click()); await w(b, 1500); ok('回答後可以鎖定', await n(b) === 6, b.notes.join()); await a.evaluate(() => mrRefresh()); await w(a, 800);
  ok('寄送仍可全出、不多配、不會反過來問', await can(a) === 10 && !await a.evaluate(() => mrOver().size) && !await vis(a, '#mrAsk'));

  const c = await imp('第二批寄送', ship('MORE')); await c.evaluate(() => { $('#boxOn').checked = $('#sceneBox').checked = true; }); await pickOpt(c, 'kind', 'ship'); await pickOpt(c, 'who', 'me'); await go(c);
  ok('選「寄送、這批先出」：不分箱、不保留給對方、收件人欄不動', await c.evaluate(() => !boxOn() && state.rounds.share.keep === false && state.headers[state.map.name] === '收件人')); await c.close();

  const d = await imp('不是同一批', pick('NOPE', NM)); await d.click('#mrAsk [data-mrask=""]'); await w(d, 1200); ok('按「不是」：什麼都沒改', !await d.evaluate(() => mrOn() || state.outSys === 'yc') && !await vis(d, '#mrAsk'));
  await d.reload(); await w(d, 1800); ok('按「不是」：重新整理也不再問', await d.evaluate(() => state.projectName) === '不是同一批' && !await vis(d, '#mrAsk'));
  await d.evaluate(() => $('#lockNow').click()); await w(d, 900); ok('按「不是」後可以照常鎖定', await n(d) === 10, d.notes.join()); await d.close();

  const e = await imp('別家', ship('OTHR', 10, ['別家商品'])); ok('商品沒有重疊：不問', !await vis(e, '#mrAsk')); await e.evaluate(() => { document.querySelector('#vendorYes') && document.querySelector('#vendorYes').click(); $('#lockNow').click(); }); await w(e, 900); ok('不相關的專案鎖定正常', await n(e) === 10); await e.close();
  const f = await imp('會員帳號不是電話', pick('MAIL', NM, i => `user${i}abc`).map((r, i) => [...r, i ? '' : '別的格式'])); await pickOpt(f, 'kind', 'pick'); await pickOpt(f, 'who', 'other'); await go(f);
  ok('會員帳號不像電話：不亂帶，紅字請人選', await f.evaluate(() => state.map.phone) === -1 && /「收件人電話」找不到/.test(await f.innerText('#mrDid'))); await f.close();
  await a.close(); await b.evaluate(async () => { for(const r of await dbAll()){ r.updatedAt = Date.now() - 100 * 864e5; await dbPut(r); } }); await b.close();
  const g = await imp('三個月後', pick('LATE', NM)); ok('超過 90 天沒用的分輪專案：不問', !await vis(g, '#mrAsk'));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
