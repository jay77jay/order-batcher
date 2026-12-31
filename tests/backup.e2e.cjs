// v2.51 備份直接存進「EZFUN備份／阿空訂單整理」、還原、清理日常前自動備份。全部假資料。執行：node tests/backup.e2e.cjs
const {open, checker, book, fs, path} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ob-bk-'));
const FILE = book(path.join(TMP, 'daily.xlsx'), [['S', [['訂單編號', '收件人', '電話', '地址', '品名', '數量'], ...[1, 2, 3].map(i => ['X' + i, '測試' + i, '091111111' + i, `台北市中山區${i}號`, '海報', 1])]]]);
(async () => {
  const T = await open(), {ok, end} = checker(), html = fs.readFileSync(path.join(__dirname, '..', 'order-batcher.html'));
  await T.ctx.route('http://localhost/**', r => r.fulfill({contentType: 'text/html; charset=utf-8', body: html}));
  await T.ctx.addInitScript(() => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('EZFUN備份', {create: true}); });
  const p = await T.ctx.newPage(), errs = [], dl = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); p.on('download', d => dl.push(d.suggestedFilename()));
  await p.goto('http://localhost/order-batcher.html'); await p.waitForTimeout(700);
  const files = () => p.evaluate(async () => { const o = []; try{ const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('EZFUN備份')).getDirectoryHandle('阿空訂單整理'); for await(const [n, h] of d.entries()) o.push([n, await (await h.getFile()).text()]); }catch(e){} return o; });
  await p.setInputFiles('#file', FILE); await p.waitForFunction(() => state.parsed && state.parsed.orders.size === 3 && state.projectId, null, {timeout: 15000}); await p.evaluate(() => saveProjectNow());
  await p.evaluate(() => { document.querySelector('#projBackup').click(); }); await p.click('dialog.ezbk button:has-text("選資料夾")'); await p.waitForTimeout(700);
  let f = await files(); ok('備份存進子資料夾，沒有另外下載', f.length === 1 && /_專案備份_/.test(f[0][0]) && !dl.length, [f.map(x => x[0]), dl]);
  const j = JSON.parse(f[0][1]); ok('備份有原始訂單檔', !!j.project.fileData && j.project.fileData.length > 1000);
  const back = path.join(TMP, 'b.json'); fs.writeFileSync(back, f[0][1]); await p.setInputFiles('#backupFile', back); await p.waitForTimeout(1500); ok('備份檔可以還原', await p.evaluate(() => state.parsed && state.parsed.orders.size === 3));
  const rec = await p.evaluate(() => { document.querySelector('#projClean').click(); const b = [...document.querySelectorAll('#cleanList input[data-id]')]; b.forEach(x => { x.checked = true; }); document.querySelector('#cleanBackup').checked = true; return b.length; });
  if(rec){ await p.evaluate(() => { document.querySelector('#cleanGo').disabled = false; document.querySelector('#cleanGo').click(); }); await p.waitForTimeout(1800); f = await files(); ok('清理日常前先備份進資料夾', f.some(x => /日常出貨_/.test(x[0]) && JSON.parse(x[1]).projects.length === rec) && !dl.length, f.map(x => x[0])); }
  else ok('清理日常：清單要有東西可以測', false);
  const q = await T.ob(); ok('沒有程式錯誤', !errs.length && !T.errs.length, [errs, T.errs]); end();
})().catch(e => { console.log(e); process.exit(1); });
