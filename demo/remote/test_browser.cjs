// Prueba del mando y de la pantalla sencilla con sesiones independientes de navegador.
const { chromium } = require("../../frontend/node_modules/playwright");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const path = require("node:path");
const root=path.resolve(__dirname,"../..");
const port=18765, url="http://127.0.0.1:"+port;
async function test(){
  const server=spawn(process.env.PYTHON || (process.platform==="win32"?"python":"python3"),
    ["-u",path.join(__dirname,"server.py"),"--port",String(port)],{windowsHide:true});
  server.stderr.pipe(process.stderr);
  let browser;
  try {
    await new Promise((ok,fail)=>{
      server.stdout.once("data",ok); server.once("exit",()=>fail(Error("Servidor no disponible")));
      server.once("error",fail);
    });
    browser=await chromium.launch(process.platform==="win32"?{channel:"chrome"}:{});
    const errors=[];
    const page=async (width,height)=>{
      const p=await browser.newPage({viewport:{width,height},hasTouch:width<760});
      p.setDefaultTimeout(4500);
      p.on("pageerror",err=>errors.push(err.message));
      // Aquí asoma también la política de contenido: no admite estilos ni guiones en línea.
      p.on("console",m=>{if(m.type()==="error")errors.push(m.text().split("#")[0])});
      return p;
    };
    const phone=await page(390,844), laptop=await page(1366,920), screen=await page(1220,820);
    const snap=async(p,name)=>{await p.waitForTimeout(300);await p.screenshot({path:path.join(root,"data/demo/"+name+".png")})};
    const noOverflow=async p=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const hito=(p,n,total)=>p.locator("#progress",{hasText:`Hito ${n} de ${total}`}).waitFor();
    // Tras cada orden el mando descansa un instante, y la prueba espera a que acabe, como haría una persona.
    const pulsa=async(p,selector)=>{
      await p.locator("#transport:not([data-reposo])").waitFor({state:"attached"});
      await (p===phone?p.locator(selector).tap():p.locator(selector).click());
    };

    await laptop.goto(url+"/connect");
    await noOverflow(laptop);
    const {mando,sencilla}=Object.fromEntries(await laptop.locator("a[data-rol]").evaluateAll(links=>links.map(a=>[a.dataset.rol,a.href])));
    assert.ok(mando&&sencilla);
    assert.equal(await laptop.locator("svg.qr").count(),0,"Un móvil no llega a 127.0.0.1");
    const open=async(p,link)=>{await p.goto(link);await p.locator("#app").waitFor()};
    await Promise.all([open(phone,mando),open(laptop,mando),open(screen,sencilla)]);
    assert.equal(new URL(phone.url()).hash,"","La clave no se queda en la barra de direcciones");
    await snap(laptop,"d2-desktop");

    // Las dos vistas, a todos los anchos
    for(const width of [320,360,390,430,768,930,1000,1100,1180,1440]){
      await laptop.setViewportSize({width,height:840});
      for(const vista of ["library","deck"]){
        const boton=laptop.locator(`#tabs [data-tab=${vista}]`);
        if(await boton.isVisible())await boton.click();
        await laptop.locator("#"+vista).waitFor();
        await noOverflow(laptop);
        assert.deepEqual(await laptop.locator(`#${vista} :is(.case,button,h2,.hito)`).evaluateAll(nodos=>nodos
          .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.textContent)),[],`${vista} a ${width}`);
      }
    }
    await laptop.setViewportSize({width:1366,height:920});

    // Encontrar un caso
    const casos=laptop.locator(".case");
    for(const [filtro,n] of [["ficticios",8],["datos",17],["Investigación",6],["todos",25]]){
      await laptop.locator("#filters").selectOption(filtro);
      assert.equal(await casos.count(),n,filtro);
    }
    await laptop.locator("#search").fill("no existe");
    await laptop.getByText("Ningún caso coincide").waitFor();
    await laptop.locator("#search").fill("");

    // Pasar hitos a mano: se empieza en manual, y un doble toque avanza uno solo
    assert.equal(await phone.locator("#speed").inputValue(),"0");
    assert.equal(await phone.locator("#play").isVisible(),false);
    await phone.locator("#forward").dblclick();
    await Promise.all([hito(phone,1,7),hito(screen,1,7)]);
    await phone.waitForTimeout(1000);
    await hito(phone,1,7);
    await pulsa(phone,"#forward");
    await Promise.all([phone,laptop,screen].map(p=>hito(p,2,7)));
    await snap(phone,"d2-phone");
    await snap(screen,"d2-screen");
    for(const control of ["#forward","#library","#settings"])assert.equal(await screen.locator(control).isVisible(),false);

    // Con las flechas, salvo mientras se escribe
    await laptop.locator("#title").click();
    await laptop.keyboard.press("ArrowRight");
    await hito(screen,3,7);
    await laptop.locator("#transport:not([data-reposo])").waitFor();
    await laptop.keyboard.press("ArrowLeft");
    await hito(screen,2,7);
    await laptop.locator("#search").press("ArrowRight");
    await laptop.waitForTimeout(500);
    await hito(laptop,2,7);

    // A ciegas y la cola, entre los dos mandos
    await phone.locator("#blind").check();
    await screen.getByText("Caso a ciegas").waitFor();
    await phone.locator("#masked").waitFor();
    await phone.locator("#tabs [data-tab=library]").tap();
    await snap(phone,"d2-catalog");
    await phone.locator("#search").fill("NASHUA");
    await phone.locator("[data-add=H06]").tap();
    await laptop.locator("#queue [data-remove]").waitFor();
    await pulsa(phone,"#loadNext");
    await laptop.locator("#title",{hasText:"El falso positivo de NASHUA"}).waitFor();
    assert.equal(await phone.locator("#deck").isVisible(),true,"Al abrir un caso se vuelve a «Presentar»");

    // Avance automático hasta el final, y el final descubre el caso
    await laptop.locator("#speed").selectOption("30");
    await pulsa(laptop,"#play");
    await screen.getByText("Finalizado",{exact:true}).waitFor();
    await screen.getByText("Falso positivo en Finanzas",{exact:true}).waitFor();
    assert.equal(await laptop.locator("#forward").isDisabled(),true);
    await phone.reload();
    await phone.getByText("Finalizado",{exact:true}).waitFor();

    // Una decisión detiene el avance y las opciones ocupan el sitio de «Siguiente»
    await laptop.locator("#list [data-select=R02]").click();
    await hito(laptop,0,3);
    await pulsa(laptop,"#play");
    await laptop.locator('[data-answer="1"]').waitFor();
    assert.equal(await laptop.locator("#forward").isVisible(),false);
    await snap(laptop,"d2-decision");
    await pulsa(laptop,'[data-answer="1"]');
    await screen.getByText(/preserva el servicio/).waitFor();

    await laptop.locator("#draw").click();
    await laptop.locator("#seed").fill("38");
    await laptop.locator("#lottery button").click();
    await laptop.getByText("Preparado",{exact:true}).waitFor();
    assert.deepEqual(errors,[]);

    // Sin red no se puede pulsar nada, y al volver sigue donde estaba
    await phone.route("**/state",route=>route.abort());
    await phone.getByText("Sin conexión",{exact:true}).waitFor();
    assert.equal(await phone.locator("#deck").evaluate(n=>n.inert),true);
    await phone.unroute("**/state");
    await phone.getByText("Conectado",{exact:true}).waitFor();
    assert.equal(await phone.locator("#deck").evaluate(n=>n.inert),false);
    console.log("OK · mando en móvil y portátil, teclado, decisión, pantalla sencilla, recarga y corte de red");
  } finally {if(browser)await browser.close();server.kill()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
