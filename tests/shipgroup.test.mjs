// 物流欄歸類（shipGroup）回歸測試：node tests/shipgroup.test.mjs
// 從 order-batcher.html 取出 norm 與 shipGroup 直接執行，不需要瀏覽器
import {readFileSync} from 'fs';
// 檔案是 CRLF 換行，正規式的 . 不吃 \r，要先換成 \n 才找得到「const norm = …\n」
const html = readFileSync(new URL('../order-batcher.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pick = re => { const m = html.match(re); if(!m) throw new Error('找不到 ' + re); return m[0]; };
const src = pick(/const norm = .*\n/) + pick(/const HOME_GENERIC = .*\n/) + pick(/function shipGroup\(v\)\{[\s\S]*?\n\}\n/);
const shipGroup = new Function(src + 'return shipGroup;')();
const cases = [
  ['7-11', '7-11'], ['711', '7-11'], ['７－１１', '7-11'], ['7-11超商取貨', '7-11'], ['7-ELEVEN', '7-11'], ['7-11 交貨便', '7-11'],
  ['全家', '全家'], ['全家超商取貨', '全家'], ['宅配', '宅配'], ['新竹物流', '新竹'], ['黑貓宅急便', '黑貓'],
  ['蝦皮店到店', '蝦皮店到店'], ['蝦皮店到店 - 隔日到貨', '蝦皮店到店'], ['店到家宅配 - 標準包裹', '蝦皮店到家'],
  ['宅配到府  / TW Standard Shipping', '新竹'], ['宅配到府', '新竹'],
  ['7-ELEVEN 店到店', '7-11'], ['7-11店到店', '7-11'], ['全家店到店', '全家'], ['萊爾富店到店', '萊爾富'], ['OK 店到店', 'OK'], ['店到店', '蝦皮店到店'],
  ['蝦皮_標準配送', '蝦皮店到店'], ['蝦皮__隔日到貨', '蝦皮店到店'], ['蝦皮 7-ELEVEN', '蝦皮店到店'], ['俬儲宅配', '俬儲宅配'], ['宅配通', '宅配通'],
  ['', ''], ['0', ''], ['123', ''], ['2026-11-30', ''], [null, ''],
];
let fail = 0;
for(const [v, want] of cases){ const got = shipGroup(v); if(got !== want){ fail++; console.log('✗', JSON.stringify(v), '→', JSON.stringify(got), '應為', JSON.stringify(want)); } else console.log('✓', JSON.stringify(v), '→', JSON.stringify(got)); }
console.log(`\n${cases.length - fail} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
