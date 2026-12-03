
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const password='ModaBem-Demo-2026!';
const output=process.env.MB_SCREENSHOTS||'artifacts';
await mkdir(output,{recursive:true});
const servers=[];
async function start(directory,port) {
  const origin='http://127.0.0.1:'+port;
  const server=spawn(process.execPath,['scripts/demo.mjs'],{cwd:directory,env:{...process.env,PORT:String(port)},stdio:'inherit'});
  servers.push(server);
  for(let attempts=0;attempts<50;attempts++) {
    if(server.exitCode!==null) throw new Error('O servidor de demonstração terminou antes de iniciar.');
    if(await fetch(origin+'/healthz').then(r=>r.ok).catch(()=>false))return origin;
    await delay(250);
  }
  throw new Error('Servidor indisponível na porta '+port);
}

let browser;
try {
  const origin=await start(process.cwd(),3194);
  browser=await chromium.launch(process.env.MB_CHROME_CHANNEL?{channel:process.env.MB_CHROME_CHANNEL}:{});
  const desktop=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await desktop.newPage();
  const capture=async name=>page.screenshot({path:output+'/'+name+'.png',fullPage:true});
  const login=async address=>{
    await page.goto(origin+'/entrar');
    await page.getByLabel('E-mail').fill(address);
    await page.locator('#auth-password').fill(password);
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await page.waitForURL(origin+'/conta');
  };
  for(const width of [320,375,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:940});
    await page.goto(origin+'/');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Rolagem horizontal na largura '+width);
    if (width===390||width===1440)await capture('v31-home-'+width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.mobile-nav summary').click();
  assert.equal(await page.getByRole('navigation',{name:'Menu principal mobile'}).isVisible(),true);
  await page.getByRole('navigation',{name:'Menu principal mobile'}).getByRole('link',{name:'Criar conta'}).click();
  assert.equal(await page.getByLabel('Confirme a senha').isVisible(),true);
  await capture('v31-cadastro-mobile');
  await page.setViewportSize({width:1440,height:950});
  await capture('v31-cadastro-desktop');
  await page.goto(origin+'/entrar');
  await page.locator('#auth-password').fill(password);
  await page.getByRole('button',{name:'Mostrar'}).click();
  assert.equal(await page.locator('#auth-password').getAttribute('type'),'text');
  await capture('v31-login');
  await login('doador@example.test');
  await capture('v31-conta');
  await page.goto(origin+'/doar');
  assert.equal(await page.locator('[data-stepper] [aria-current=step]').innerText(),'Categoria');
  await page.getByLabel('Camisetas e regatas').check();
  await capture('v31-doacao');
  await page.getByRole('button',{name:'Continuar'}).click();
  await page.getByLabel('Quantidade',{exact:true}).fill('2');
  assert.match(await page.locator('[data-estimate]').innerText(),/40/);
  await page.getByRole('button',{name:'Continuar'}).click();
  await page.locator('select[name=point]').selectOption('demonstracao');
  await page.getByRole('button',{name:'Continuar'}).click();
  await page.getByRole('button',{name:'Registrar doação'}).click();
  await page.waitForURL(/\/doacoes\/[a-f\d-]+/);
  await capture('v31-acompanhamento');
  const qr=PNG.sync.read(await page.locator('img.qr').screenshot());
  const decoded=jsQR(Uint8ClampedArray.from(qr.data),qr.width,qr.height);
  assert.equal(decoded?.data,await page.locator('.protocol').innerText());
  await page.goto(origin+'/recompensas');
  await capture('v31-recompensas');
  await page.locator('.header-actions button').click();
  await login('equipe@example.test');
  await page.goto(origin+'/admin');
  assert.match(await page.locator('main').innerText(),/Entregas aprovadas por mês/);
  await capture('v31-admin');

  const fallback=await browser.newContext({javaScriptEnabled:false});
  const nojs=await fallback.newPage();
  await nojs.goto(origin+'/entrar');
  await nojs.locator('[name=email]').fill('doador@example.test');
  await nojs.locator('[name=password]').fill(password);
  await nojs.getByRole('button',{name:'Entrar',exact:true}).click();
  await nojs.goto(origin+'/doar');
  assert.equal(await nojs.locator('fieldset').count(),4);
  assert.equal(await nojs.locator('select[name=point]').isVisible(),true);
  await fallback.close();

  if(process.env.MB_BASELINE) {
    const old=await start(process.env.MB_BASELINE,3195);
    const baseline=await browser.newPage({viewport:{width:1440,height:950}});
    for(const [name,path] of [['home','/'],['cadastro','/cadastro']]) {
      await baseline.goto(old+path);
      await baseline.screenshot({path:output+'/v30-'+name+'.png',fullPage:true});
    }
  }
  console.log('Navegação, 7 larguras, login, doação, QR independente, administração e modo sem JavaScript passaram.');
} finally {
  await browser?.close();
  for(const server of servers)server.kill();
}
