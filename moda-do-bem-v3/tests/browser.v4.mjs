import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { qrMatrix } from '../src/qr.mjs';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const origin='http://127.0.0.1:3198';
const password='ModaBem-Demo-2026!';
const artifacts=process.env.MB_SCREENSHOTS||'artifacts-v4';
const metrics={};
const channel=process.env.MB_CHROME_CHANNEL?{channel:process.env.MB_CHROME_CHANNEL}:{};
async function syntheticCamera(protocol) {
  const directory=await mkdtemp(join(tmpdir(),'moda-qr-test-'));
  const video=join(directory,'qr.y4m');
  const width=320,height=240,moduleSize=8;
  const matrix=qrMatrix(protocol);
  const luma=Buffer.alloc(width*height,235);
  const chroma=Buffer.alloc(width*height/2,128);
  const startX=(width-matrix.length*moduleSize)/2,startY=(height-matrix.length*moduleSize)/2;
  for (const [y,row] of matrix.entries()) {
    for (const [x,black] of row.entries()) {
      if(!black)continue;
      for(let line=0;line<moduleSize;line++) {
        const start=(startY+y*moduleSize+line)*width+startX+x*moduleSize;
        luma.fill(16,start,start+moduleSize);
      }
    }
  }
  const frame=Buffer.concat([Buffer.from('FRAME\n'),luma,chroma]);
  await writeFile(video,Buffer.concat([Buffer.from('YUV4MPEG2 W320 H240 F15:1 Ip A1:1 C420jpeg\n'),frame,frame,frame,frame]));
  let capture;
  try {
    capture=await chromium.launch({...channel,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture='+video]});
    const page=await capture.newPage();
    await page.goto(origin+'/entrar');
    await page.getByLabel('E-mail').fill('fiscal@example.test');
    await page.locator('#auth-password').fill(password);
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await page.waitForURL(origin+'/conta');
    await page.goto(origin+'/fiscal');
    assert.match((await page.request.get(origin+'/fiscal')).headers()['permissions-policy'],/camera=\(self\)/);
    await page.getByRole('button',{name:'Abrir câmera'}).click();
    await page.getByRole('heading',{name:protocol,exact:true}).waitFor({timeout:10000});
    metrics.syntheticCamera=true;
  } finally {
    await capture?.close();
    await rm(directory,{recursive:true,force:true});
  }
}
const server=spawn(process.execPath,['scripts/demo-v4.mjs'],{env:{...process.env,MB_DEMO_PASSWORD:'ModaBem-Demo-2026!',PORT:'3198'},stdio:'inherit'});
let browser;
try {
  for(let i=0;i<50;i++) {
    if(await fetch(origin+'/healthz').then(r=>r.ok).catch(()=>false))break;
    if(i===49||server.exitCode!==null)throw new Error('Servidor V4 indisponível');
    await wait(200);
  }
  await mkdir(artifacts,{recursive:true});
  browser=await chromium.launch(channel);
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  const screenshot=name=>page.screenshot({path:artifacts+'/'+name+'.png',fullPage:true});
  const login=async address=>{
    await page.goto(origin+'/entrar');
    await page.getByLabel('E-mail').fill(address);
    await page.locator('#auth-password').fill(password);
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await page.waitForURL(origin+'/conta');
  };
  const other=async email=>{
    await context.clearCookies();
    await login(email);
  };
  const responsive=async(label,url)=>{
    for(const width of [320,375,390,768,1024,1440]) {
      await page.setViewportSize({width,height:870});
      await page.goto(origin+url);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Rolagem horizontal: '+label+' '+width);
      if(width===390||width===1440)await screenshot(label+'-'+width);
    }
  };
  async function verifyQr() {
    const png=PNG.sync.read(await page.locator('img.qr').screenshot());
    const decoded=jsQR(Uint8ClampedArray.from(png.data),png.width,png.height)?.data;
    assert.ok(decoded,'QR não decodificado');
    assert.equal((await page.locator('.protocol').first().innerText()).trim(),decoded);
    return decoded;
  }
  await login('doador@example.test');
  await responsive('pontuacao-modalidades','/pontuacao');
  await page.locator('[data-points-simulator] [name=category]').selectOption('Camisetas');
  await page.locator('[data-points-simulator] [name=destination]').selectOption('recycling');
  await page.locator('[data-points-simulator] [name=quantity]').fill('3');
  assert.match(await page.locator('[data-points-simulator] output').innerText(),/15 pontos estimados/);
  await responsive('v4-doacao','/doar');
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/doar');
  const started=performance.now();
  assert.equal(await page.locator('[name=condition_0]').count(),0);
  await page.locator('[name=category_0]').selectOption('Camisetas');
  await page.locator('[name=quantity_0]').fill('2');
  await page.getByRole('button',{name:'Adicionar grupo'}).click();
  await page.locator('[name=category_1]').selectOption('Calças');
  await page.locator('[name=destination_1][value=recycling]').check();
  await page.locator('[name=quantity_1]').fill('1');
  await page.getByRole('button',{name:'Escolher local'}).click();
  await page.getByRole('button',{name:'Revisar doação'}).click();
  assert.match(await page.locator('[data-v4-summary]').innerText(),/40 pontos estimados/);
  await page.getByRole('button',{name:'Registrar doação'}).click();
  await page.waitForURL(/\/doacoes\//);
  metrics.donationSeconds=+( (performance.now()-started)/1000 ).toFixed(3);
  const donation=page.url();
  const protocol=await verifyQr();
  await screenshot('v4-acompanhamento');
  await other('fiscal@example.test');
  await responsive('v4-fiscal','/fiscal');
  await page.locator('[name=code]').fill(protocol);
  await page.getByRole('button',{name:'Consultar',exact:true}).click();
  const recycle=page.locator('fieldset').filter({hasText:'Reciclagem'}).last();
  await recycle.getByLabel('Quantidade aceita').fill('0');
  await recycle.getByLabel('Justificativa da alteração').fill('Material recusado');
  await page.getByLabel('Justificativa geral').fill('Apenas as peças sociais passaram');
  await screenshot('v4-fiscal-conferencia');
  await page.getByRole('button',{name:'Finalizar fiscalização'}).click();
  await page.waitForURL(origin+'/fiscal?status=analise');
  assert.match(await page.locator('main').innerText(),/Aprovada parcialmente/);
  await page.goto(origin+'/logistica');
  await screenshot('v4-logistica');
  await other('doador@example.test');
  await page.goto(donation);
  assert.match(await page.locator('main').innerText(),/Aprovada parcialmente/);
  await responsive('v4-marketplace','/recompensas');
  await page.getByRole('button',{name:'Resgatar benefício'}).click();
  await page.waitForURL(origin+'/carteira?status=vale');
  const voucher=await verifyQr();
  await screenshot('v4-carteira');
  await other('atendimento@example.test');
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/partners/validar');
  const startUse=performance.now();
  await page.locator('[name=code]').fill(voucher);
  await page.getByRole('button',{name:'Consultar',exact:true}).click();
  await page.getByRole('heading',{name:'Voucher válido'}).waitFor();
  await screenshot('v4-validacao');
  await page.getByRole('button',{name:'Confirmar utilização'}).click();
  await page.waitForURL(origin+'/partners/validar?status=vale');
  metrics.voucherSeconds=+((performance.now()-startUse)/1000).toFixed(3);
  await page.locator('[name=code]').fill(voucher);
  await page.getByRole('button',{name:'Consultar',exact:true}).click();
  await page.getByRole('heading',{name:'Voucher utilizado'}).waitFor();
  await other('lojista@example.test');
  await responsive('v4-partners','/partners');
  await page.goto(origin+'/financeiro');
  await screenshot('v4-financeiro');
  await syntheticCamera(protocol);
  await writeFile(artifacts+'/medicoes.json',JSON.stringify({...metrics,type:'automação sem participantes'},null,2));
  console.log(JSON.stringify(metrics));
} finally {
  await browser?.close();
  server.kill();
}
