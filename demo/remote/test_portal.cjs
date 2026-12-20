// Integración D2 → D3 en local, sin la API compartida ni acceso a Internet.
const {chromium}=require("../../frontend/node_modules/playwright")
const {spawn}=require("node:child_process")
const path=require("node:path")
const assert=require("node:assert/strict")
const url="http://127.0.0.1:18766"
async function main(){
  const server=spawn(process.platform==="win32"?"python":"python3",["-u",path.join(__dirname,"server.py"),"--port","18766"],{windowsHide:true})
  server.stderr.pipe(process.stderr)
  let browser
  try{
    await new Promise((ok,fail)=>{server.stdout.once("data",ok); server.once("exit",()=>fail(Error("Servicio detenido"))); server.on("error",fail)})
    browser=await chromium.launch({...(process.platform==="win32"?{channel:"chrome"}:{}),args:["--enable-unsafe-swiftshader"]})
    const errors=[]
    const control=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
    const screen=await browser.newPage({viewport:{width:1440,height:940}})
    for(const p of [control,screen]){
      p.setDefaultTimeout(7500)
      p.on("pageerror",e=>errors.push(e.message))
      p.on("console",m=>{if(m.type()==="error")errors.push(m.text().split("#")[0].slice(0,200))})
      await p.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort())
    }
    const snap=async name=>screen.screenshot({path:path.resolve(__dirname,"../../data/demo/d3-"+name+".png")})
    await control.goto(url+"/connect")
    const {mando,pantalla}=Object.fromEntries(await control.locator("a[data-rol]").evaluateAll(links=>links.map(a=>[a.dataset.rol,a.href])))
    assert.ok(pantalla,"Ejecutar npm run build:demo")
    await Promise.all([control.goto(mando),screen.goto(pantalla)])
    // Tras cada orden el mando descansa un instante, y la prueba espera a que acabe.
    const pulsa=async selector=>{await control.locator("#transport:not([data-reposo])").waitFor({state:"attached"});await control.locator(selector).tap()}
    await screen.getByRole("region",{name:/Grafo de DMEVALS/}).waitFor()
    for(let i=1;i<=4;i++){
      await pulsa("#forward")
      await screen.getByText(new RegExp("Hito "+i+" de 7")).waitFor()
    }
    await screen.getByText(/Ruta calculada por Datalog/).waitFor()
    await screen.locator('[data-paso^="07c142"]').waitFor({state:"attached"})
    await screen.waitForTimeout(3500) // el salto se dibuja una vez y se queda quieto
    await snap("grafo")
    const button=screen.getByRole("button",{name:"Maqueta 3D"})
    if(await button.isEnabled()){
      await button.click()
      await screen.locator("canvas").first().waitFor()
      await screen.waitForTimeout(2400)
      await snap("maqueta")
      await screen.getByRole("button",{name:"Grafo 2D"}).click()
      console.log("WebGL disponible, vista 3D montada")
    }
    await pulsa("#forward")
    await screen.getByText(/Hito 5 de 7/).waitFor()
    assert.equal(await screen.locator('[data-paso^="585dd"]').count(),0)
    await control.locator("#blind").check()
    await screen.getByText("Caso a ciegas").waitFor()
    assert.equal(await screen.locator(".demo-prioridad").count(),0)
    await control.locator(".interruptor").tap()
    await screen.getByText("De Ventas a Finanzas",{exact:true}).waitFor()
    await pulsa("[data-op=back]")
    await screen.getByText(/Hito 4 de 7/).waitFor()
    await screen.reload()
    await screen.getByText(/Hito 4 de 7/).waitFor()
    await pulsa("[data-op=reset]")
    await screen.getByText(/Hito 0 de 7/).waitFor()
    assert.equal(await screen.locator("[data-paso]").count(),0)
    await control.locator('[data-tab=library]').tap()
    await control.locator('[data-select=V01]').tap()
    await screen.locator(".demo-laboratorio").waitFor()
    await control.locator('[data-tab=library]').tap()
    await control.locator('[data-select=F01]').tap()
    await screen.getByRole("region",{name:/Grafo de Helios/}).waitFor()
    await screen.evaluate(()=>sessionStorage.clear())
    await screen.emulateMedia({reducedMotion:"reduce"})
    await screen.goto(url+"/demo")
    await screen.getByText(/Ensayo local/).waitFor()
    await screen.setViewportSize({width:390,height:844})
    for(let i=0;i<4;i++)await screen.getByRole("button",{name:"Siguiente",exact:true}).click()
    await screen.getByText(/Ruta calculada por Datalog/).waitFor()
    assert.equal(await screen.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.equal(await screen.locator('[data-sale="false"] .demo-prioridad').evaluate(el=>getComputedStyle(el).animationName),"none")
    await snap("movil")
    assert.deepEqual(errors,[])
    console.log("OK · grafo, P2, revisión, modo a ciegas, recarga, reinicio, otro caso y respaldo sin mando")
  }finally{if(browser)await browser.close();server.kill()}
}
main().catch(e=>{console.error(e.message.replace(/http[^ ]+/g,"URL").slice(0,1200));process.exitCode=1})
