const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {visible,login,elegirEstacion,filaBici}=require('./ui.cjs');
const base=process.env.BIKEGO_TEST_URL||'http://127.0.0.1:8082',out=process.env.BIKEGO_PRODUCT_OUTPUT||'/tmp/bikego-producto/diseno';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BIKEGO_CHROME_PATH?{executablePath:process.env.BIKEGO_CHROME_PATH}:{})});const checks=[],errors=[];try{
for(const width of [1440,768,390]){const c=await browser.newContext({viewport:{width,height:950},locale:'es-CO'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
await p.goto(base);await visible(p.getByRole('button',{name:'Vamos a rodar →'}));
const foto=await p.request.get(base+'/images/armenia-cielos-abiertos.jpg');assert.equal(foto.status(),200);assert.match(foto.headers()['content-type'],/^image\//);
await p.screenshot({path:path.join(out,`acceso-${width}.png`),fullPage:true});
await login(p,base,'laura@correo.com');await elegirEstacion(p,'EST-05');await visible(filaBici(p,'BG-').first());
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert(!/\b(prueba|prototipo|demostración|simulador)\b/i.test(await p.locator('body').innerText()));
await p.screenshot({path:path.join(out,`explorar-${width}.png`),fullPage:true});
if(width>=768){assert(/Punto de encuentro/.test(await p.locator('.referencia-estacion').innerText()));await p.locator('.mk-estacion').nth(4).hover({force:true});await p.waitForTimeout(600);await p.screenshot({path:path.join(out,`acceso-estadio-${width}.png`),fullPage:true});}
await p.getByRole('button',{name:'Cuenta y pagos',exact:true}).click();await visible(p.getByRole('heading',{name:'Cuenta y pagos',exact:true}));
await p.getByRole('button',{name:width<768?'Cerrar sesión':'Salir',exact:true}).click();await visible(p.getByRole('button',{name:'Vamos a rodar →'}));
checks.push({ancho:width,resultado:'APROBADO',verificado:'Foto cargada, navegación accesible, sin desbordamiento ni etiquetas técnicas, punto de encuentro visible'});await c.close();}
assert.equal(errors.length,0,errors.join('\n'));console.log(checks);
}finally{fs.writeFileSync(path.join(out,'Resultados_Diseno.json'),JSON.stringify({checks,erroresJS:errors},null,2));await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
