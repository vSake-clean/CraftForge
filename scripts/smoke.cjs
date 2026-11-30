// Test dymny: uruchamia zbudowaną aplikację w Electronie, wykonuje scenariusz i zapisuje zrzuty.
// Użycie: xvfb-run -a npx electron scripts/smoke.cjs <katalog_na_zrzuty>
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const OUT = process.argv[process.argv.length - 1];
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
app.commandLine.appendSwitch('use-gl', 'angle');
app.commandLine.appendSwitch('use-angle', 'swiftshader');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.on('browser-window-created', (_e, win) => {
  let started = false;
  win.webContents.on('console-message', (ev) => {
    const lvl = ev.level ?? '';
    if (String(lvl).match(/error|warn|3|2/)) console.log('[renderer]', ev.message);
  });
  win.webContents.on('did-finish-load', async () => {
    if (started) return;
    if (!win.webContents.getURL().includes('test')) return win.loadURL('app://local/index.html?test=1');
    started = true;
    const js = (code) => win.webContents.executeJavaScript(code);
    const shot = async (name) => {
      await sleep(600);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
      console.log('shot', name);
    };
    try {
      win.setSize(1500, 920);
      await sleep(1500);
      await js(`new Promise(r => { const t = setInterval(() => { if (window.__cf) { clearInterval(t); r(); } }, 50); })`);
      await shot('01-empty');
      const steps = require(path.join(__dirname, 'smoke-steps.cjs'));
      await steps({ js, shot, sleep, win });
    } catch (err) {
      console.log('SMOKE ERROR', err && err.stack ? err.stack : err);
    }
    app.exit(0); // exit, a nie quit – pomija pytanie o niezapisane zmiany
  });
});

require('../electron/main.cjs');
