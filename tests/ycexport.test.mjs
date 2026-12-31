// 畇成出庫單＋貨到付款 回歸測試（v1.51）：node tests/ycexport.test.mjs
// 從 order-batcher.html 取出實際的 ycSheetRows／ycWorkbook 執行，再用 xlsx-js-style 寫成 .xls（biff8）讀回來檢查。資料是假資料。
import {readFileSync, writeFileSync} from 'fs';
import {createRequire} from 'module';
const require = createRequire(import.meta.url);
const XLSX = require('xlsx-js-style');
const html = readFileSync(new URL('../order-batcher.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pick = re => { const m = html.match(re); if(!m) throw new Error('找不到 ' + re); return m[0]; };
const src = pick(/const YC_HEADERS = .*\n/) + pick(/const YC_WIDTHS = .*\n/) + pick(/const COD_RE = .*\n/)
  + pick(/const SG_ID_ABC = [\s\S]*?\nfunction sgMallId\(o\)\{[\s\S]*?\n\}\n/)
  + pick(/function getTodayTW\(\)\{.*\}\n/) + pick(/function textCols\(ws, aoa, cols\)\{[\s\S]*?\n\}\n/)
  + pick(/function ycDate\(\)\{[\s\S]*?const YC_BOOK = .*\n/)
  + (html.match(/const outNote = .*\n/) || [''])[0] + (html.match(/const canonOf = .*\n/) || [''])[0] + (html.match(/function outLines\(o\)\{[\s\S]*?\n\}\n/) || [''])[0]   // v1.65 出庫單同 SKU 合成一列;
const api = new Function('XLSX', 'state', 'opts', src + `
  const $ = () => ({checked: opts.seqName}), faRow = () => null, sgShipOf = o => o.shipVia || '宅配', skuOf = n => ({綠茶: 'TEA-01', 紙袋: 'BAG-02'})[n] || '', nameMap = {}, giftOn = () => !!opts.gift;
  return {ycSheetRows, ycWorkbook, YC_BOOK, YC_HEADERS, COD_RE, COD_NOT};`);
const A = api(XLSX, {projectCreated: Date.parse('2026-12-03T10:00:00+08:00'), sgIdV: 1, parsed: {fileSku: {}}}, {seqName: true, gift: true});

let fail = 0; const ok = (c, msg) => { console.log(c ? '✓' : '✗', msg); if(!c) fail++; };
const order = (id, over = {}) => { const items = new Map(over.items || [['綠茶', 2]]);
  return {id, seq: 7, name: '王小明', phone: '0912345678', addr: '新北市汐止區大同路1號', note: '', shipVia: '新竹物流', ext: {}, lines: new Map(), gifts: [], ...over, items, oNames: [...items.keys()]}; };

// 1. 欄位與填法
const o1 = order('#32028', {items: [['綠茶', 2], ['紙袋', 1]], note: '送禮用', ext: {pay: '黑貓宅配(貨到付款)', total: '1,895', email: 'a@b.c', invTitle: '某某公司', taxId: '01234567'},
  lines: new Map([['綠茶', {note: '禮盒包裝', sub: 1500, unit: '盒'}]]), gifts: [{sku: 'GIFT-1', name: '提袋', qty: 1}]});
const rows = A.ycSheetRows([o1]), H = A.YC_HEADERS, col = (r, h) => r[H.indexOf(h)];
ok(rows[0].join() === '單號,訂單日期,收件人,收件人電話,收件人地址,收件人Email,付款方式,物流方式,訂單備註,訂單金額,發票抬頭,統一編號,商品編號,商品名稱,數量,小計,單位,明細備註', '表頭＝畇成範本 18 欄');
ok(rows.length === 4, '兩個品項＋贈品＝3 列');
ok(rows.slice(1).every(r => col(r, '單號') === '#32028'), '同一張單每列單號相同（廠商單號不變）');
ok(rows.slice(1).every(r => col(r, '收件人') === '7_王小明' && col(r, '收件人電話') === '0912345678' && col(r, '付款方式') === '黑貓宅配(貨到付款)'), '整單欄位每一列都填、收件人加單序');
ok(col(rows[1], '訂單金額') === 1895 && col(rows[2], '訂單金額') === '' && col(rows[3], '訂單金額') === '', '訂單金額只填第一列、去掉千分位');
ok(col(rows[1], '明細備註') === '禮盒包裝' && col(rows[1], '小計') === 1500 && col(rows[1], '單位') === '盒', '明細備註、小計、單位跟著品項');
ok(col(rows[3], '商品編號') === 'GIFT-1' && col(rows[3], '明細備註') === '贈品' && col(rows[3], '小計') === 0, '贈品接在最後，明細備註「贈品」');
ok(/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(col(rows[1], '訂單日期')), '訂單日期＝今天 yyyy/m/d：' + col(rows[1], '訂單日期'));
ok(col(rows[1], '物流方式') === '新竹物流', '物流方式照 SG 配送方式規則');
// 2. 短單號沿用 SG 防撞號
ok(/^20261203A[2-9A-HJ-NP-Z]{4}$/.test(col(A.ycSheetRows([order('A')])[1], '單號')), '單號 A：同 SG 規則加日期與檢查碼');

// 3. 寫成 .xls 讀回來
const buf = XLSX.write(A.ycWorkbook(rows), {...A.YC_BOOK, type: 'buffer'});
ok(buf[0] === 0xD0 && buf[1] === 0xCF, '.xls 是 OLE（Excel 97-2003）格式');
const back = XLSX.read(buf, {type: 'buffer'}), ws = back.Sheets[back.SheetNames[0]];
const aoa = XLSX.utils.sheet_to_json(ws, {header: 1, defval: ''});
ok(aoa[0].join() === rows[0].join() && aoa[2][H.indexOf('商品名稱')] === '紙袋', '讀回來的中文表頭與內容正確');
ok(ws.D2.t === 's' && ws.D2.v === '0912345678', '電話存文字（開頭 0 保留）');
if(process.argv[2]) writeFileSync(process.argv[2], buf);

// 4. 貨到付款判斷
const cod = t => A.COD_RE.test(t) && !A.COD_NOT.test(t);
ok(['7-11取貨付款', '黑貓宅配(貨到付款)', '7-11 貨到付款', 'COD'].every(cod), '貨到付款的寫法都認得');
ok(!['全家 取貨不付款', '7-11取貨不付款', 'LINE_PAY', '宅配', '銀行轉帳', 'Codex'].some(cod), '取貨不付款、一般付款不算');

console.log(fail ? `\n${fail} 項失敗` : '\n全部通過'); process.exit(fail ? 1 : 0);
