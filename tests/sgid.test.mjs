// SG 商城訂單編號防撞號 回歸測試（v1.49）：node tests/sgid.test.mjs
// 從 order-batcher.html 取出實際的 sgSheetRows 執行，看「商城訂單編號」欄。資料是假資料。
import {readFileSync} from 'fs';
const html = readFileSync(new URL('../order-batcher.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pick = re => { const m = html.match(re); if(!m) throw new Error('找不到 ' + re); return m[0]; };
const opt = re => (html.match(re) || [''])[0];   // 修正前沒有這段也要能跑（看得到失敗）
const src = pick(/const SG_HEADERS = .*\n/) + pick(/const SG_CONST = .*\n/) + opt(/const SG_ID_ABC = [\s\S]*?\nfunction sgMallId\(o\)\{[\s\S]*?\n\}\n/) + pick(/function sgSheetRows\(orderList\)\{[\s\S]*?\n\}\n/)
  + (html.match(/const outNote = .*\n/) || [''])[0] + (html.match(/const canonOf = .*\n/) || [''])[0] + (html.match(/function outLines\(o\)\{[\s\S]*?\n\}\n/) || [''])[0]   // v1.65 出庫單同 SKU 合成一列;
const DAY = Date.parse('2026-12-02T14:30:00+08:00');
const order = (id, over = {}) => { const items = over.items || [['小黑盒', 1]]; return {id, seq: 1, name: '王小明', phone: '0912345678', addr: '台南市中西區一路1號', note: '', ...over, oNames: items.map(x => x[0]), items: new Map(items)}; };
const run = (orders, st = {}) => new Function('orders', 'state', src + `const $ = () => ({checked: false}), faRow = () => null, sgShipOf = () => '', skuOf = () => '', nameMap = {}, giftOn = () => false;
  return sgSheetRows(orders).slice(1).map(r => r[SG_HEADERS.indexOf('商城訂單編號')]);`)(orders, {projectCreated: DAY, sgIdV: 1, parsed: {fileSku: {}}, ...st});
let fail = 0; const ok = (c, msg) => { console.log(c ? '✓' : '✗', msg); if(!c) fail++; };
const one = (id, over, st) => run([order(id, over)], st)[0];

const a = one('A');
ok(/^20261202A[2-9A-HJ-NP-Z]{4}$/.test(a), '單號 A：日期＋單號＋4 碼：' + a);
ok(/^202612021[2-9A-HJ-NP-Z]{4}$/.test(one('1')), '單號 1：' + one('1'));
ok(/^20261202無單號5[2-9A-HJ-NP-Z]{4}$/.test(one('無單號-5')), '單號空白：' + one('無單號-5'));
ok(a !== one('A', {name: '陳小華'}), '同天另一檔的 A 單（收件人不同）：不同編號');
ok(a !== one('A', {addr: '台北市'}) && a !== one('A', {phone: '0922222222'}) && a !== one('A', {items: [['小黑盒', 2]]}), '地址、電話、數量不同：不同編號');
ok(a === one('A', {seq: 9, note: '改備註'}), '同一張單同一天重複匯入：編號相同（SG 會擋）');
ok(one('A', {items: [['甲', 1], ['乙', 2]]}) === one('A', {items: [['乙', 2], ['甲', 1]]}), '品項先後不影響');
ok(a !== one('A', {}, {projectCreated: DAY + 864e5}), '隔天的 A 單：不同編號');
ok(one('A', {}, {projectCreated: Date.parse('2026-12-02T00:30:00+08:00')}).startsWith('20261202'), '日期用台灣時區');
const same = run([order('A', {items: [['甲', 1], ['乙', 2]]})]);
ok(same.length === 2 && same[0] === same[1], '同一張單的每一列編號相同');
for(const id of ['261130MX8KTMYS', 'MOLLIS20267977', '#7325', '#29518', '5MQGEK0001', '2611031800701585']) ok(one(id) === id, '廠商自己的單號不變：' + id);
ok(one('A', {}, {sgIdV: 0}) === 'A', '舊版建的專案：維持原單號（可能已上傳過 SG）');

console.log(fail ? `\n${fail} 項失敗` : '\n全部通過'); process.exit(fail ? 1 : 0);
