// 欄位自動對應＋品項名稱＋SG 配送方式 回歸測試（v1.43）：node tests/fieldmap.test.mjs
// 從 order-batcher.html 取出實際程式直接執行，不需要瀏覽器。資料是照真實表頭編的假資料（不放客戶個資）。
import {readFileSync} from 'fs';
const html = readFileSync(new URL('../order-batcher.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pick = re => { const m = html.match(re); if(!m) throw new Error('找不到 ' + re); return m[0]; };
const src = pick(/const FIELD_DEFS = \[[\s\S]*?\n\];\n/) + pick(/const norm = .*\n/) + pick(/const normHeader = .*\n/)
  + pick(/function shipGroup\(v\)\{[\s\S]*?\n\}\n/) + pick(/const sgShipOf = .*\n/) + pick(/function itemLabeler\(m\)\{[\s\S]*?\n\}\n/);
const mapLoop = pick(/const used = new Set\(\); state\.map = \{\};[\s\S]*?\n  \}\n/);
let sgDefault = '宅配';
const api = new Function('ctx', `const state = ctx.state; const $ = () => ({value: ctx.sgDefault});\n${src}
  return {norm, sgShipOf, autoMap(headers){ state.headers = headers; ${mapLoop} return state.map; },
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
const T = '【台灣總代理】ENMY 恩米小黑盒 丙烯馬克筆';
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
ok(names[3] === '黑色（BAG-BK）' && names[4] === '黑色（HAT-BK）', '不同商品同名選項加 SKU：' + names[3] + '、' + names[4]);
const noOpt = A.labeler({...m, opt: -1});
ok(noOpt(ctx.state.rows[1]) === T, '沒對應選項欄時照舊用商品名稱');

// 5. SG 配送方式：有填照原文；沒填或 0 用設定值
const sg = v => A.sgShipOf({shipVia: v});
ok(sg('新竹物流') === '新竹物流', 'SG 配送方式：新竹物流照原文（以前變宅配）');
ok(sg('蝦皮店到店 - 隔日到貨') === '蝦皮店到店 - 隔日到貨', 'SG 配送方式：蝦皮店到店照原文');
ok(sg('7-11超商取貨') === '7-11超商取貨', 'SG 配送方式：超商照原文（舊行為保留）');
ok(sg('') === '宅配' && sg('0') === '宅配', 'SG 配送方式：沒填／0 用設定值');
sgDefault = '黑貓'; ok(sg('') === '黑貓', 'SG 配送方式：設定值改黑貓');

console.log(fail ? `\n${fail} 項失敗` : '\n全部通過'); process.exit(fail ? 1 : 0);
