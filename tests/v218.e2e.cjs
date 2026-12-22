// v2.18 補單用訂單編號認：門市寫在地址欄、超商改宅配、資料還是缺的要列出來。執行：cd tests && node v218.e2e.cjs（訂單是虛構的）
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v218-'));
const H = ['單號', '收件人', '收件人電話', '收件人地址', '超商名稱', '收件人Email', '物流方式', '商品編號', '商品名稱', '數量'], H2 = H.filter(h => h !== '超商名稱');
const A0 = '台北市測試路1號', r = (id, n, ph, addr, store, ship, item = '書') => [id, n, ph, addr, store, id + '@x.com', ship, 'S-' + item, item, 1], ns = a => a.filter((_, i) => i !== 4);
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob(), ev = (f, a) => page.evaluate(f, a);
  const load = async (n, rows) => { await page.setInputFiles('#file', book(path.join(TMP, n), [['單', rows]])); await page.waitForTimeout(2200); };
  const st = ids => ev(ids => ids.map(i => { const o = state.result.orders.get(i); return {mk: !!o.mk, wait: o.mkWait || '', bad: o.mkBad || '', store: o.ext.store || '', held: !!o.held, ship: o.shipName}; }), ids), box = () => page.locator('#mkBox').innerText().catch(() => '');
  const O = [1, 2, 3, 4, 5, 6, 7].map(i => r('AAT00' + i, '乙' + i, '095520000' + i, `台北市測試路${i}號`, `全家,測${i}店,02000${i}`, '全家'));
  for(let i = 10; i < 40; i++) O.push(r('AAT0' + i, '乙' + i, '09552000' + i, `台北市測試路${i}號`, `全家,測${i}店,0200${i}`, '全家'));
  await load('原專案.xlsx', [H, ...O]);
  await ev(() => { setMode('project', true); state.cvsMarks = {}; for(let i = 1; i <= 7; i++) state.cvsMarks['AAT00' + i] = '門市查不到'; autoLock('t'); group(); scheduleSave(); }); await page.waitForTimeout(2000);
  await load('補單.xlsx', [H2, ns(r('N1', '丙1', '0912000001', A0, '', '宅配')),
    ns(r('AAT001', '乙1', '0955200001', '711 測甲門市,123456', '', '7-11店到店')),       // 門市寫在地址欄
    ns(r('AAT002', '乙2', '0955200002', '新北市測試街22號', '', '宅配')),                  // 超商改宅配、地址也換了
    ns(r('AAT003', '乙3', '0955200003', '7-11 測丙門市', '', '7-11店到店')),              // 換超商但還是缺店號
    ns(r('AAT004', '王小明', '0912999999', '新北市測試街44號', '', '宅配').map(x => x === 'AAT004@x.com' ? 'other@x.com' : x)),               // 改宅配，收件人、電話全換
    ns(r('AAT005', '乙5', '0955200005', '台北市測試路5號', '', '全家')),                   // 什麼都沒改，還是缺
    ns(r('AAT006', '乙6', '0955200006', '7-11,測己門市,123461', '', '7-11店到店')),
    ns(r('N2', '丙2', '0912000002', '7-11,測庚門市,123462', '', '7-11店到店')),
    ns(r('N3', '丙3', '0912000003', '台北市測試路9號 7-11 123463', '', '7-11店到店'))]);
  const [a1, a2, a3, a4, a5, a6, n1, n2, n3] = await st(['AAT001', 'AAT002', 'AAT003', 'AAT004', 'AAT005', 'AAT006', 'N1', 'N2', 'N3']), t = await box(), J = JSON.stringify;
  ok('門市寫在地址欄（711 店名,店號）：讀得到、自動補寄', a1.mk && a1.store === '7-11,測甲門市,123456', J(a1)); ok('逗號寫法也可以', a6.mk && a6.store === '7-11,測己門市,123461', J(a6));
  ok('超商改宅配、地址也換：自動補寄', a2.mk && a2.ship === '宅配' && !a2.wait, J(a2));
  ok('換超商還缺店號：不會悄悄當新單，要人選', !a3.mk && /^⚠/.test(a3.wait) && a3.held && /店號|門市/.test(a3.bad), J(a3)); ok('畫面寫明缺什麼', /資料還是不齊：找不到7-11門市和店號/.test(t), t);
  ok('編號相同但人和電話都換：要人確認', !a4.mk && /^⚠/.test(a4.wait), J(a4)); ok('什麼都沒改又缺：照一般資料不齊，但會列出來', !a5.mk && !a5.wait && !!a5.bad && /AAT005/.test(t) && /跟之前的資料一樣/.test(t), J(a5));
  ok('新單不受影響', !n1.mk && !n1.wait && !n1.bad && !n2.mk && n2.store === '7-11,測庚門市,123462', J([n1, n2])); ok('地址裡只有店號、沒店名：不亂猜', !n3.store, J(n3));
  ok('大型專案的補單切成專案出貨', await ev(() => state.mode) === 'project');
  await ev(() => { const s = document.querySelector('[data-mkdec][data-id="AAT003"]'); s.value = 'reship'; s.dispatchEvent(new Event('change', {bubbles: true})); }); const b3 = (await st(['AAT003']))[0]; ok('選了補寄就列為補寄', b3.mk && !b3.wait, J(b3));
  // 備註寫上門收回：先擋下來問，不能直接寄出去
  const HN = [...H2, '訂單備註'], nt = (id, n, m) => [...ns(r(id, n, '09120001' + id.slice(1), A0, '', '宅配')), m];
  await load('收回.xlsx', [HN, nt('K01', '戊1', '上門收回一組書籍'), nt('K02', '戊2', '請勿收回紙箱'), nt('K03', '戊3', '請交給收件人本人'), nt('K04', '戊4', '家人代收')]);
  const k = await st(['K01', 'K02', 'K03', 'K04']); ok('備註「上門收回」：擋下來問', /^⚠ 可能是換貨或收回/.test(k[0].wait) && k[0].held, J(k[0])); ok('其他備註照常出貨', k.slice(1).every(x => !x.wait && !x.held), J(k));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
