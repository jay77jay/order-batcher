// 欄位自動對應＋品項名稱＋SG 配送方式 回歸測試（v1.43）：node tests/fieldmap.test.mjs
// 從 order-batcher.html 取出實際程式直接執行，不需要瀏覽器。資料是照真實表頭編的假資料（不放客戶個資）。
import {readFileSync} from 'fs';
const html = readFileSync(new URL('../order-batcher.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pick = re => { const m = html.match(re); if(!m) throw new Error('找不到 ' + re); return m[0]; };
const src = pick(/const FIELD_DEFS = \[[\s\S]*?\n\];\n/) + pick(/const norm = .*\n/) + pick(/const normHeader = .*\n/)
  + pick(/function shipGroup\(v\)\{[\s\S]*?\n\}\n/) + pick(/const SHIP_NAMES = .*\n/) + pick(/function guessShipCol\(\)\{[\s\S]*?\n\}\n/) + pick(/const HOME_GENERIC = .*\n/) + pick(/const sgShipOf = [\s\S]*?\};\n/) + pick(/const OPT_ONLY_LEN = .*\n/) + pick(/function itemLabeler\(m\)\{[\s\S]*?\n\}\n/);
// v1.66 品項名稱判斷 SKU 是否相同時用 skuKey（大小寫、全形、空白不計）
const skuSrc = ['const spaceless = ', 'const normId = ', 'const skuKey = '].map(k => (html.match(new RegExp(k + '.*\n')) || [''])[0]).join('');
const mapLoop = pick(/const used = new Set\(\); state\.map = \{\};[\s\S]*?(?=\n  \/\/ 只有選項欄、沒有商品名稱欄)/);
let sgDefault = '宅配';
const api = new Function('ctx', `const state = ctx.state; const $ = () => ({value: ctx.sgDefault});\n${skuSrc}${src}
  return {norm, sgShipOf, guessShip(headers, rows, map){ Object.assign(state, {headers, rows, headerIdx: 0, map}); return guessShipCol(); }, autoMap(headers, rows){ const keep = state.rows; Object.assign(state, {headers, headersRaw: headers, rows: rows || [headers], headerIdx: 0}); ${mapLoop} if(!rows) state.rows = keep; return state.map; },
    labeler(m){ return itemLabeler(m); }};`);
const ctx = {state:{}, get sgDefault(){ return sgDefault; }};
const A = api(ctx);

let fail = 0; const ok = (c, msg) => { console.log(c ? '✓' : '✗', msg); if(!c) fail++; };
const mapOf = headers => { const m = A.autoMap(headers); return k => m[k] >= 0 ? headers[m[k]] : ''; };

// 1. 蝦皮匯出（家物市 2026-12-01 出庫單）
const shopee = ['訂單編號','商品名稱','商品選項名稱','商品選項貨號','數量','寄送方式','包裹查詢號碼','商品金額','','不含灰底筆數 (獨立訂單)','灰底筆數 (重複品項)'];
let c = mapOf(shopee);
ok(c('item') === '商品名稱' && c('opt') === '商品選項名稱', '蝦皮：商品名稱＋商品選項名稱都對應到');
ok(c('sku') === '商品選項貨號', '蝦皮：SKU＝商品選項貨號');
ok(c('qty') === '數量', '蝦皮：數量');
ok(c('ship') === '寄送方式', '蝦皮：物流＝寄送方式');

// 2. 標準出庫單範本（多數廠商）：不能被這次改動影響
const std = ['訂單編號','收件人','收件人電話','收件人地址','商品編號','商品名稱','數量','物流方式','訂單備註','統一編號'];
c = mapOf(std);
ok(c('item') === '商品名稱' && c('opt') === '' && c('sku') === '商品編號' && c('qty') === '數量' && c('ship') === '物流方式', '標準範本：對應不變、沒有選項欄');

// 3. SG 格式（商品SKU／商品數量／配送方式）
c = mapOf(['商城訂單編號','訂單編號','收件人名字','配送方式','商品SKU','商品名稱','商品數量','商品類型','商品價格']);
ok(c('qty') === '商品數量', 'SG 格式：數量＝商品數量（以前沒對應，每列算一件）');
ok(c('sku') === '商品SKU' && c('ship') === '配送方式', 'SG 格式：SKU、配送方式');

// 4. 品項名稱：同一個賣場標題底下不同選項要分開；選項空白用商品名稱；不同商品選項同名加 SKU
const T = '【台灣總代理 2.0上架】ENMY 恩米小黑盒 爆閃小黑盒 丙烯馬克筆 直液式軟頭 彩色筆';   // 蝦皮賣場標題（超過 30 字）
ctx.state.headerIdx = 0;
ctx.state.rows = [shopee,
  ['A1', T, '小黑盒1.0經典款-36色英文版', 'BK01-36E', 5, '蝦皮店到店 - 隔日到貨'],
  ['A2', T, '小黑盒1.0經典款-80色英文版', 'BK01-80E', 1, '新竹物流'],
  ['A3', '勾線筆單品', '', 'LN01', 1, '店到家宅配 - 標準包裹'],
  ['A4', '帆布袋', '黑色', 'BAG-BK', 1, ''],
  ['A5', '帽子', '黑色', 'HAT-BK', 1, '0']];
const m = A.autoMap(shopee), lab = A.labeler(m), names = ctx.state.rows.slice(1).map(lab);
ok(names[0] !== names[1], '36 色、80 色是不同品項（以前併成同一個）');
ok(names[0] === '小黑盒1.0經典款-36色英文版', '品項顯示選項名稱：' + names[0]);
ok(names[2] === '勾線筆單品', '選項空白用商品名稱');
ok(names[3] === '帆布袋 黑色' && names[4] === '帽子 黑色', '短品名＋同名選項：品名已能區分：' + names[3] + '、' + names[4]);
// 長標題（只顯示選項）底下兩個不同 SKU 同名選項：加 SKU
const L = T + ' 第二賣場';
ctx.state.rows.push(['A6', L, '小黑盒1.0經典款-36色英文版', 'BK01-36E-B', 1, '']);
const lab2 = A.labeler(m);
ok(lab2(ctx.state.rows[1]) === '小黑盒1.0經典款-36色英文版（BK01-36E）' && lab2(ctx.state.rows[6]) === '小黑盒1.0經典款-36色英文版（BK01-36E-B）', '長標題同名選項不同 SKU：加 SKU');
const noOpt = A.labeler({...m, opt: -1});
ok(noOpt(ctx.state.rows[1]) === T + '（BK01-36E）', '沒對應選項欄、同品名不同 SKU：加 SKU 分開（v1.44）');
ok(noOpt(ctx.state.rows[3]) === '勾線筆單品', '沒對應選項欄、品名只對一個 SKU：照舊用商品名稱');
ok(A.labeler({...m, opt: -1, sku: -1})(ctx.state.rows[1]) === T, '沒有選項也沒有 SKU 欄：照舊用商品名稱');
// v1.54 品名只差空白（mollis 2026-12-03）：當成同一個商品，用第一次出現的寫法
{ const keep = ctx.state.rows;
  ctx.state.rows = [shopee, ['B1', 'mollis無痕日拋褲-1號 (咖)', '', 'MU-M022917-F031', 1, ''], ['B2', 'mollis無痕日拋褲-1號(咖)', '', 'MU-M022917-F031', 1, ''], ['B3', 'mollis無痕日拋褲-1號 (紫)', '', 'MU-M022916-F031', 1, '']];
  const lb = A.labeler(m), ns = ctx.state.rows.slice(1).map(lb);
  ok(ns[0] === ns[1] && ns[0] === 'mollis無痕日拋褲-1號 (咖)', '品名只差空白：併成同一個品項（用第一次的寫法）');
  ok(ns[2] !== ns[0], '咖／紫還是不同品項');
  ok(lb.merged.size === 1, '記下合併了哪些寫法（給提示用）');
  ctx.state.rows = keep; }

// 6. 馥芙：尺寸放在「規格」欄、商品編號是規格層的 SKU（v1.44）
const fufu = ['訂單編號','收件人姓名','收件人手機','收件人郵遞區號','收件人地址','商品編號','商品名稱','規格','數量','單價','備註','顧客備註'];
c = mapOf(fufu);
ok(c('item') === '商品名稱' && c('opt') === '規格' && c('sku') === '商品編號' && c('addr') === '收件人地址' && c('phone') === '收件人手機', '馥芙：規格當選項、地址不選到郵遞區號');
const mf = A.autoMap(fufu);
ctx.state.rows = [fufu, ['1','A','09','711','T1','SNPT1YW130','Sunny小小人物套裝','亮黃130',1], ['2','B','09','','','SNPT1BU90','Sunny小小人物套裝','水藍90',1]];
const lf = A.labeler(mf);
ok(lf(ctx.state.rows[1]) === 'Sunny小小人物套裝 亮黃130' && lf(ctx.state.rows[2]) === 'Sunny小小人物套裝 水藍90', '馥芙：品名＋規格，亮黃130、水藍90 分開：' + lf(ctx.state.rows[1]));

// 7. 辣太后：樞紐表（商品標籤、SUM of 數量、收件人地址 1）（v1.44）
const lata = ['單號','訂單日期','收件人','物流方式','CVS 出貨編號','收件人電話','收件人地址 郵遞區號','收件人 城市','收件人地址 1','商品編號','商品標籤','SUM of 數量'];
c = mapOf(lata);
ok(c('item') === '商品標籤', '辣太后：商品名稱＝商品標籤（以前包含相符選到商品編號）：' + c('item'));
ok(c('sku') === '商品編號', '辣太后：SKU＝商品編號');
ok(c('qty') === 'SUM of 數量', '辣太后：數量＝SUM of 數量（以前每列算一件）');
ok(c('addr') === '收件人地址 1', '辣太后：地址＝收件人地址 1（以前選到郵遞區號）：' + c('addr'));

// 5. SG 配送方式：有填照原文；沒填或 0 用設定值
const sg = v => A.sgShipOf({shipVia: v});
ok(sg('新竹物流') === '新竹物流', 'SG 配送方式：新竹物流照原文（以前變宅配）');
ok(sg('蝦皮店到店 - 隔日到貨') === '蝦皮店到店 - 隔日到貨', 'SG 配送方式：蝦皮店到店照原文');
ok(sg('7-11超商取貨') === '7-11超商取貨', 'SG 配送方式：超商照原文（舊行為保留）');
ok(sg('') === '宅配' && sg('0') === '宅配', 'SG 配送方式：沒填／0 用設定值');
ok(sg('宅配到府  / TW Standard Shipping') === '新竹物流', 'SG 配送方式：宅配到府（沒指定物流）→ 新竹物流（v1.45）');
ok(sg('宅配') === '宅配', 'SG 配送方式：單寫宅配照原文（暮雨是宅配通，不能改）');
sgDefault = '黑貓'; ok(sg('') === '黑貓', 'SG 配送方式：設定值改黑貓');

// 8. 馥芙沒有物流欄，711／全家寫在「收件人郵遞區號」（v1.46）
{
  const fm = A.autoMap(fufu), rows = [fufu, ['1','A','09','711'], ['2','B','09','全家'], ['3','C','09','325'], ['4','D','09','']];
  ok(fufu[A.guessShip(fufu, rows, fm)] === '收件人郵遞區號', '馥芙：自動把郵遞區號欄當物流欄');
  const rows2 = [fufu, ['1','A','09','221'], ['2','B','09','325']];
  ok(A.guessShip(fufu, rows2, A.autoMap(fufu)) === -1, '郵遞區號欄全是數字：不當物流欄');
}

// 9. 寄件人欄（v1.47）：有「寄件人」欄才對應；標準範本沒有，不能誤抓「寄件人電話」
c = mapOf(std);
ok(c('sender') === '', '標準範本：沒有寄件人欄');
c = mapOf(['訂單編號','收件人','收件人電話','收件人地址','商品名稱','數量','寄件人電話','寄件人']);
ok(c('sender') === '寄件人', '有寄件人欄：每單寄件人');
c = mapOf(['訂單編號','收件人','收件人電話','收件人地址','商品名稱','數量','寄件人電話']);
ok(c('sender') === '', '只有寄件人電話：不當寄件人');

// 10. 福達（v1.50）：兩個「商品名稱」、收件人電話整欄空白、備註／買家備註
{
  const fd = ['單號','商品總價','商品名稱','商品名稱','商品編號','數量','收件人地址','收件者電話','收件人電話','收件人','寄送方式','出貨方式','買家備註','備註'];
  const rows = [fd, ['A1','899','短標題','A07M','MZP-13','1','地址','0912','','王','新竹物流','','',''], ['A1','','','毛氈貓抓板桔色','A-0002','1','','','','','新竹物流','','','取出塞進去'],
    ['A2','399','短標題','','X1','1','地址','0913','','李','新竹物流','','','']];
  const x = A.autoMap(fd, rows), lb = A.labeler(x);
  ok(x.item === 2 && x.opt === 3, '福達：第一個商品名稱是標題、第二個是品項');
  ok(lb(rows[1]) === 'A07M' && lb(rows[2]) === '毛氈貓抓板桔色' && lb(rows[3]) === '短標題', '福達：品項用第二個商品名稱，空白才用標題');
  ok(fd[x.phone] === '收件者電話', '福達：收件人電話整欄空白 → 用收件者電話');
  ok(x.note < 0 && fd[x.lineNote] === '備註' && fd[x.note2] === '買家備註', '福達：「備註」是明細備註（v1.55）、買家備註是訂單備註');
  c = mapOf(['訂單編號','商品名稱','備註']); ok(c('note') === '備註' && c('lineNote') === '', '沒有買家備註時，「備註」仍是訂單備註');
  ok(fd[x.ship] === '寄送方式' && fd[x.sku] === '商品編號', '福達：寄送方式、商品編號');
  c = mapOf(['訂單編號','商品名稱','訂單備註','備註']); ok(c('note') === '訂單備註', '有訂單備註時優先');
}

console.log(fail ?`\n${fail} 項失敗` : '\n全部通過'); process.exit(fail ? 1 : 0);
