// v2.48 換補貨 → 阿空出貨：來回件＋代收貨款、補寄、出庫單編號、單號回傳、防重複、取消。全部假資料
const {open, checker, XLSX, fs, path} = require('./lib.cjs');
(async () => {
  const T = await open(), {ok, end} = checker(), wait = (p, ms) => p.waitForTimeout(ms);
  const J = x => JSON.stringify(x), ready = p => p.waitForFunction(() => typeof state !== 'undefined' && !!state && !state.restoring && typeof faList !== 'undefined');
  const imp = async (p, name, rows) => { await p.evaluate(async ([name, rows]) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['訂單編號','收件人','收件人電話','收件人地址','商品編號','商品名稱','數量'], ...rows]), '訂單'); await loadFile(new File([XLSX.write(wb, {type:'array', bookType:'xlsx'})], name)); }, [name, rows]); await wait(p, 800); };
  // 原專案：4 單出過貨
  const p = await T.ob(); await ready(p); const R = [1,2,3,4].map(i => [`YS000${i}`, `測試${'甲乙丙丁'[i-1]}`, `091100000${i}`, `台北市測試路${i}號`, 'SK-XL', '(6)Tee White XL號', 1]);
  await imp(p, '原專案.xlsx', [...R, ['YS0009','測試戊','0911000009','台北市測試路9號','SK-L','(5)Tee White L號',1]]);
  const pid0 = await p.evaluate(async () => { document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試廠商'; nameMap['(5)Tee White L號'] = '(5)短袖 白-L'; nameMap['(6)Tee White XL號'] = '(6)短袖 白-XL'; skuMap['(5)Tee White L號'] = 'SK-L'; skuMap['(6)Tee White XL號'] = 'SK-XL'; saveSettings(); group(); $('#lockNow').click(); await saveProjectNow(); return state.projectId; });
  // 換補貨：阿空專案、另一個有舊 SKU 表的專案（編號 (5) 是別的商品）
  const a = await T.as(); await a.evaluate(async pid0 => {
    DB.projects.push({id:'V', name:'舊專案', kind:'project', client:'測試廠商', sender:'測試廠商', createdAt:nowIso(), orderCount:0, skuMap:[{code:'5', sku:'WRONG-5', name:'(5)藍 L', en:'(5)Tee Blue', size:'L'}]}, {id:'Y', name:'原專案', kind:'project', client:'寄件員', sender:'寄件員', createdAt:nowIso(), orderCount:0, obIds:[pid0]}); ORDERS.V = {}; ORDERS.Y = {};
    const mk = (n, type, kind, out, back, req) => { const no = 'YS000' + n; ORDERS.Y[no] = {orderNo:no, seq:String(n), name:'測試'+'甲乙丙丁'[n-1], phone:'091100000'+n, address:`台北市測試路${n}號`, tracking:'350000000'+n, contents:'x', station:{}, history:[]}; const c = makeCase({pid:'Y', orderNo:no, type, receivedAt:today(), request:req, tasks:[]}); const t = newTask(c, kind); t.contents = out; t.retContents = back; c.tasks = [t]; DB.cases.push(c); };
    mk(1,'換貨','來回件','(5)短袖 白-L×1','(6)短袖 白-XL×1','(6) 換 (5)｜運費：客人付'); mk(2,'換貨','來回件','(5)短袖 白-L×1','(6)短袖 白-XL×1','(6) 換 (5)｜運費：客人付'); mk(3,'缺件補寄','寄出','(6)短袖 白-XL×2','','少兩件'); mk(4,'缺件補寄','寄出','沒看過的商品×1','','少一件');
    CUR = 'Y'; rebuildIndex(); clearTimeout(_saveT); await saveMainNow(); await saveOrders('Y'); await obLoad(); renderAll(); gotoTab('ship'); }, pid0).catch(async e => { console.log('setup', e.message); });
  ok('SKU 用阿空的對照，不借別的專案', await a.evaluate(() => { const c = DB.cases[0], t = c.tasks[0]; return suggestItems(c, t, 'out').startsWith('SK-L 1') && suggestItems(c, t, 'in').startsWith('SK-XL 1'); }), await a.evaluate(() => suggestItems(DB.cases[0], DB.cases[0].tasks[0], 'out')));
  await a.evaluate(() => { shipToggle(true); }); await a.click('#toObBtn'); await a.waitForSelector('dialog.ask');
  ok('代收預設 240；對不到的 SKU 空白', J(await a.$$eval('[data-cod]', L => L.map(x => x.value))) === J(['240','240','','']) && await a.inputValue('[data-row]:has-text("YS0004") [data-sku]') === '', J(await a.$$eval('[data-cod]', L => L.map(x => x.value))));
  if(process.argv[2]) await a.screenshot({path: process.argv[2]});
  await a.click('dialog.ask [data-v="ok"]'); ok('沒有 SKU 不能送', await a.isVisible('dialog.ask') && /YS0004.*沒有 SKU/.test(await a.innerText('#toObMsg')), await a.innerText('#toObMsg'));
  await a.fill('[data-row]:has-text("YS0002") [data-cod]', ''); await a.fill('[data-row]:has-text("YS0004") [data-sku]', 'SK-NEW 1'); await a.click('dialog.ask [data-v="ok"]'); ok('客人付運費：沒代收也沒勾已付，不能送', /YS0002.*代收/.test(await a.innerText('#toObMsg')), await a.innerText('#toObMsg'));
  await a.check('[data-row]:has-text("YS0002") [data-paid]'); await a.click('dialog.ask [data-v="ok"]'); await wait(a, 600);
  const st = () => a.evaluate(() => DB.cases.map(c => { const t = c.tasks[0]; return [c.orderNo, t.state, !!t.toOb, t.toOb && t.toOb.name || '', t.cod || '', t.tracking]; }));
  let s = await st(); ok('4 筆已傳', s.every(x => x[1] === '已建單' && x[2]), J(s));
  ok('已傳的不能再匯出、不列在 SG 出庫', await a.evaluate(() => { shipToggle(true); $('sgOutSent').checked = false; return selectedShip().length === 0 && sgOutRows().length === 0; }));
  // 取消第 4 筆
  await a.evaluate(() => { const c = DB.cases[3]; return toObCancel(c.id, c.tasks[0].id); }); await wait(a, 500); s = await st(); ok('還沒建專案可以取消', s[3][1] === '待安排' && !s[3][2], J(s[3]));
  // 阿空
  await wait(p, 300); ok('阿空跳出 3 單要出', /3 單要出：測試廠商/.test(await p.innerText('#faBox')) && /代收貨款 1 單，共 \$240/.test(await p.innerText('#faBox')), await p.innerText('#faBox'));
  const pB = await T.ob(); await ready(pB); await wait(pB, 1500); if(process.argv[3]) await p.locator('#faBox').screenshot({path: process.argv[3]});
  await Promise.all([p.evaluate(() => document.querySelector('[data-famake]').click()), pB.evaluate(() => { const b = document.querySelector('[data-famake]'); if(b) b.click(); })]); await wait(p, 5000);
  const win = await p.evaluate(() => !!state.fromAs) ? p : pB, lose = win === p ? pB : p; ok('兩個分頁同時按，只建一個', await win.evaluate(() => !!state.fromAs) && !(await lose.evaluate(() => !!state.fromAs)));
  const q = win; let o = await q.evaluate(() => { const L = [...state.result.orders.values()]; return {name: state.projectName, L: L.map(o => [o.id, o.seq, o.rt, o.mkWait, o.held ? 1 : 0, o.cod && o.cod.amt, o.sender, [...o.items].join()]), out: state.outSys, mr: mrAskRoots().length, sg: L.map(sgMallId), map: L.map(o => [...o.items.keys()].map(n => skuMap[n]).join())}; });
  ok('3 單都要出，沒有被「以前出過貨」擋住', o.L.length === 3 && o.L.every(x => x[1] != null && !x[3] && !x[4]), J(o)); ok('來回件 2、一般寄出 1、代收 240', J(o.L.map(x => [x[0], x[2], x[5] || 0]).sort()) === J([['YS0001','swap',240],['YS0002','swap',0],['YS0003','',0]]), J(o.L));
  ok('寄件人用原專案的、出庫單編號加 -R1', o.L.every(x => x[6] === '測試廠商') && o.sg.sort().join() === 'YS0001-R1,YS0002-R1,YS0003-R1', J(o)); ok('不會問是不是同一批貨', o.mr === 0);
  await q.evaluate(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); group(); });
  const cap = await q.evaluate(async () => { const got = []; const ow = XLSX.writeFile; XLSX.writeFile = (wb, n) => got.push([n, wb.SheetNames.map(s => XLSX.utils.sheet_to_json(wb.Sheets[s], {header:1}))]); window.__got = got; const H = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /上傳檔/.test(b.textContent)).map(b => b.id); return H; });
  const [dl] = await Promise.all([q.waitForEvent('download', {timeout: 8000}).catch(() => null), q.evaluate(ids => { const b = document.getElementById(ids.find(i => /hct/i.test(i)) || ids[0]); b.click(); }, cap)]); let up = null;
  if(dl) up = XLSX.readFile(await dl.path()); else { await wait(q, 800); up = null; }
  const rows = up ? XLSX.utils.sheet_to_json(up.Sheets[up.SheetNames[0]], {header:1}) : ((await q.evaluate(() => window.__got))[0] || [0, [[]]])[1][0]; const H = rows[0] || [], ix = n => H.indexOf(n), b1 = rows.find(r => String(r.join()).includes('YS0001')) || [], b3 = rows.find(r => String(r.join()).includes('YS0003')) || [];
  ok('新竹上傳檔：備註來回件開頭、代收貨款 240', /^來回件/.test(b1[ix('備註')] || '') && String(b1[ix('代收貨款')]) === '240' && !/來回件/.test(b3[ix('備註')] || '') && !b3[ix('代收貨款')], J([cap, rows, q.notes.slice(-3)]));
  await q.evaluate(async () => { if(!lockAll()) $('#lockNow').click(); state.wbGot = {YS0001:{t:'3511111111'}, YS0003:{t:'3511111113'}}; await asSync(); }); await wait(a, 1200); s = await st();
  ok('單號傳回原案件；專案名稱有記', s[0][1] === '已寄出' && s[0][5] === '3511111111' && s[2][1] === '已寄出' && s[1][1] === '已建單' && /換補貨/.test(s[1][3]) && s[0][4] === 240, J(s)); ok('沒有多開案件', s.length === 4);
  ok('舊品列在收回追蹤', /YS0001/.test(await a.innerText('#rtTbl')), await a.innerText('#rtTbl'));
  await q.evaluate(() => saveProjectNow()); await q.reload(); await ready(q); await q.waitForFunction(() => !!state.result, null, {timeout: 20000}); await wait(q, 1500);
  o = await q.evaluate(() => [!!state.fromAs, [...state.result.orders.values()].map(o => [o.id, o.rt, o.mkWait, sgMallId(o)]), $('#faBox').hidden]); ok('重開後照舊、提示不再出現', o[0] && o[1].length === 3 && o[1].every(x => !x[2] && /-R1$/.test(x[3])) && o[2], J(o));
  // 一般匯入不受影響
  await imp(q, '一般.xlsx', [['NN0001','測試己','0911000011','台北市測試路11號','SK-L','(5)Tee White L號',1]]); ok('一般匯入不帶換補貨標記', await q.evaluate(() => !state.fromAs && [...state.result.orders.values()].map(sgMallId).join() === 'NN0001'));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
