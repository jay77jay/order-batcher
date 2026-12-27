// v2.32 欄位對應：精簡清單、真實內容、黃色提醒、沒用到的欄、看原始檔改對應、下單時間自動、畇成欄位。全部假資料。執行：node v232.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v232-')), xl = (f, rows) => book(path.join(TMP, f), [['訂單', rows]]);
const H = ['訂單編號', '成立時間', '商品名稱', '商品編號', '數量', '收件人', '收件人電話', '收件人地址', '訂單備註', '門市店號', '發票抬頭', '客服編號', '場次', '空欄'];
const row = (i, x = {}) => [`2612${String(i).padStart(6, '0')}`, `2026-12-${String(28 - i).padStart(2, '0')} 10:00`, i % 2 ? '外套-M' : '帽子', i % 2 ? 'SKU-M' : 'SKU-C', 1, `測試${i}`, `09120000${String(i).padStart(2, '0')}`, `台北市測試路${i}號`, i === 3 ? '不要放發票' : '', '', '', `C${i}`, '台北場', ''].map((v, c) => H[c] in x ? x[H[c]] : v);
const ten = f => Array.from({length: 10}, (_, i) => row(i + 1, f ? f(i + 1) : {}));
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  const load = async (f, rows) => { await p.setInputFiles('#file', xl(f, rows)); await wait(1500); await ev(() => { $('#mapPanel').open = true; }); };
  const top = () => ev(() => [...document.querySelectorAll('#mapFields > .mapf')].map(e => e.dataset.mapk).join()), v = k => p.locator('#mapv-' + k).innerText(), un = () => p.locator('#mapUnT').innerText();
  await load('甲.xlsx', [H, ...ten()]); await ev(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); }); await wait(200);
  ok('上面只列有用到的欄位', await top() === 'order,item,sku,qty,name,phone,addr,note', await top());
  ok('內容用備註最完整的那張單', /測試3/.test(await v('name')) && /不要放發票/.test(await v('note')) && /只有 1 列有|1 列有（共 10 列）/.test(await v('note')), await v('note'));
  ok('寫出幾列有填', /10 列都有/.test(await v('phone')));
  await p.click('#mapNext'); ok('換一張：所有欄位一起換', /測試4/.test(await v('name')) && /測試路4號/.test(await v('addr')) && /這張空白/.test(await v('note')), await v('addr'));
  ok('下單時間不列、成立時間自動認得', await p.locator('#map-otime').count() === 0 && await ev(() => state.headers[state.map.otime] === '成立時間' && /成立時間/.test($('#allocTime').textContent)));
  ok('選 SG 不列畇成欄位、對應保留', await p.locator('#map-invTitle').count() === 0 && await ev(() => state.map.invTitle >= 0));
  ok('對到空欄的取件店號收進其他、不提醒', await ev(() => !!$('#map-storeId').closest('details')) && !/要看/.test(await ev(() => $('#fsum-map').textContent)), await ev(() => $('#fsum-map').textContent));
  ok('沒用到的欄：2 欄有內容、1 欄空白', /還有 2 欄/.test(await un()) && await ev(() => /客服編號/.test($('#mapUn').textContent) && /場次/.test($('#mapUn').textContent) && /另外 1 欄整欄空白/.test($('#mapUn').textContent) && !/成立時間/.test($('#mapUn').textContent)), await ev(() => $('#mapUn').textContent));
  await p.locator('#mapPanel').screenshot({path: path.join(TMP, '..', 'v232-map.png')});
  await ev(() => document.querySelector('input[name="outSys"][value="yc"]').click()); await wait(200); ok('選畇成才出現畇成欄位', await p.locator('#map-invTitle').count() === 1 && await p.locator('#map-unit').count() === 1);
  ok('畇成抬頭仍是 18 個', await ev(() => ycSheetRows([...state.result.orders.values()])[0].length) === 18); await ev(() => document.querySelector('input[name="outSys"][value="sg"]').click()); await wait(200);
  ok('SG 抬頭仍是 45 個', await ev(() => SG_HEADERS.length) === 45);
  // ---- 改錯：地址對到電話、數量對到場次 ----
  await p.focus('#map-addr'); await p.selectOption('#map-addr', {label: '收件人電話'}); await wait(300);
  ok('地址對錯：那一欄標黃並說明', /看起來不像地址/.test(await v('addr')) && await p.locator('#mapv-addr.bad').count() === 1, await v('addr'));
  ok('標題與出貨前檢查都提醒', /1 欄要看/.test(await ev(() => $('#fsum-map').textContent)) && /地址對到「收件人電話」欄/.test(await p.locator('#checklist .ck-warn').innerText()));
  ok('改完焦點還在同一欄', await ev(() => document.activeElement.id) === 'map-addr');
  await ev(() => { $('#mapPanel').open = false; }); await p.click('[data-go="map:addr"]'); await wait(100); ok('按「前往」展開並到那一欄', await ev(() => $('#mapPanel').open && document.activeElement.id === 'map-addr'));
  // ---- 看原始檔，點抬頭改回來 ----
  await p.click('#mapRaw'); await wait(100); ok('原始檔：10 列、空欄不列、用到的有標', await p.locator('#rawBox tbody tr').count() === 10 && !/空欄/.test(await p.locator('#rawBox thead').innerText()) && /→ 收件人電話、收件人地址|→ 收件人地址、收件人電話/.test(await p.locator('#rawBox thead').innerText()), await p.locator('#rawBox thead').innerText());
  await p.screenshot({path: path.join(TMP, '..', 'v232-raw.png')});
  await p.click('#rawBox [data-rawcol="7"]'); await p.selectOption('#rawBox select', 'addr'); await wait(400);
  ok('點抬頭改對應：地址改回、提醒消失、視窗還開著', await ev(() => state.headers[state.map.addr] === '收件人地址' && !mapWarns().length && $('#rawDlg').open && state.mapManual.has('addr')) && /已改：收件人地址用「收件人地址」欄/.test(await p.locator('#rawInfo').innerText()), await p.locator('#rawInfo').innerText());
  await p.click('#rawBox [data-rawcol="8"]'); await p.selectOption('#rawBox select', '-'); await wait(300); ok('不使用這一欄', await ev(() => state.map.note === -1 && [...state.parsed.orders.values()].every(o => !o.note)));
  await p.click('#rawBox [data-rawcol="0"]'); ok('必填欄不能選「不使用」', await p.locator('#rawBox select option[value="-"]').count() === 0); await p.click('#rawBox [data-rawcol="8"]'); await p.selectOption('#rawBox select', 'note'); await wait(300);
  ok('沒有改到別的欄位', await ev(() => ['order', 'item', 'sku', 'qty', 'name', 'phone', 'addr', 'note'].map(k => state.headers[state.map[k]]).join()) === '訂單編號,商品名稱,商品編號,數量,收件人,收件人電話,收件人地址,訂單備註');
  await p.click('#rawClose'); await wait(900); await p.reload(); await wait(1500); await ev(() => { $('#mapPanel').open = true; });
  ok('重新整理後對應和內容都在', await ev(() => state.headers[state.map.note] === '訂單備註') && /測試/.test(await v('name')));
  // ---- 各種對錯 ----
  await load('乙.xlsx', [H, ...ten(() => ({'收件人電話': '', '數量': 1}))]); ok('電話整欄空白會提醒', /整欄空白/.test(await v('phone')) && await ev(() => mapWarns().some(x => x[0] === 'phone')));
  await load('丙.xlsx', [H, ...ten(() => ({'收件人地址': '12F, 5 Main St, Tokyo 100', '收件人電話': '+81 90-1234-5678'}))]); ok('海外地址、電話不誤報', await ev(() => mapWarns().length) === 0, await ev(() => mapWarns().join()));
  await load('丁.xlsx', [[...H, '物流方式'], ...ten(() => ({'收件人地址': '全家測試店', '收件人電話': '****123'})).map(r => [...r, '全家'])]); ok('超商單：遮住的電話不報，沒門市才報', await ev(() => mapWarns().map(x => x[0]).join()) === 'storeId', await ev(() => mapWarns().join()));
  await load('戊.xlsx', [H.map(h => h === '訂單編號' ? '號' : h), ...ten()]); ok('缺必填欄：照樣看得到內容、可以選', await p.locator('#map-order').count() === 1 && /測試/.test(await v('name')) && /缺少：訂單編號/.test(await ev(() => $('#fsum-map').textContent)));
  await p.click('#mapRaw'); await p.click('#rawBox [data-rawcol="0"]'); await p.selectOption('#rawBox select', 'order'); await wait(400); ok('從原始檔補上必填欄就讀得到訂單', await ev(() => state.parsed && state.parsed.orders.size) === 10); await p.click('#rawClose');
  await load('己.xlsx', [H, ...ten(i => ({'收件人': `<img src=x onerror=window.__x=1>${i}`}))]); await p.click('#mapRaw'); await wait(200); ok('內容當文字顯示', await ev(() => !window.__x && !document.querySelector('#mapFields img,#rawBox img'))); await p.click('#rawClose');
  // 換成列數少很多的檔案：舊訂單的列號不能拿來查新檔（開發時踩過，匯入會中斷）
  await load('長.xlsx', [H, ...Array.from({length: 60}, (_, i) => row(i + 1, {'成立時間': '2026-12-01', '訂單備註': i === 49 ? '備註在後面' : ''}))]); await p.click('#mapNext'); await load('短.xlsx', [H, row(1), row(2)]);
  ok('換成很短的檔案：正常匯入、內容是新檔的', await ev(() => state.parsed.orders.size) === 2 && /2 列都有/.test(await v('name')) && !T.errs.length, T.errs.join());
  await p.setViewportSize({width: 390, height: 844}); await wait(200); ok('手機寬度不超出', await ev(() => { const r = $('#mapFields').getBoundingClientRect(); return r.right <= innerWidth + 1 && $('#mapFields').scrollWidth <= $('#mapFields').clientWidth + 1; }));
  await p.click('#mapRaw'); await p.screenshot({path: path.join(TMP, '..', 'v232-raw-m.png')}); ok('手機：大視窗可左右捲、關閉鈕看得到', await ev(() => $('#rawBox').scrollWidth > $('#rawBox').clientWidth && $('#rawClose').getBoundingClientRect().right <= innerWidth)); await p.click('#rawClose');
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
