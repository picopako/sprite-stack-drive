const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const htmlScript=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const xrModule=fs.readFileSync(path.join(root,'xr-drive.mjs'),'utf8').replace(/^import .*\n/gm,'');
const diorama=fs.readFileSync(path.join(root,'xr-diorama.mjs'),'utf8').replace(/^export /gm,'');

const noop=()=>{};
const counters={draw:0,viewport:0,gameFrames:0,triangles:0};
const noop2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(200)}),createLinearGradient:()=>({addColorStop:noop}),createPattern:()=>0},{get:(o,k)=>o[k]??noop});
const gl = new Proxy({
  getShaderParameter:()=>true,getProgramParameter:()=>true,makeXRCompatible:async()=>{},
  drawArrays:(mode,_start,n)=>{counters.draw++;if(n>4)counters.triangles+=n/3;},viewport:()=>counters.viewport++,
  getExtension:()=>null,
},{get:(o,k)=>o[k]??(/^([A-Z_0-9]+)$/.test(k)?1:noop)});
class El {
  constructor(dataset={}) {this.events={};this.dataset=dataset;this.style={setProperty:noop};this.classList={toggle:noop,add:noop,remove:noop};this.tagName='BUTTON';this.width=0;this.height=0;}
  addEventListener(t,fn){(this.events[t]??=[]).push(fn);}
  removeEventListener(){}
  fire(t,event={}) {for(const fn of this.events[t]??[]) fn(event);}
  click(){this.fire('click');}
  getBoundingClientRect(){return {width:1200,height:550};}
  setAttribute(k,v){this[k]=v;}
  getContext(type){return type==='webgl'?gl:noop2d;}
  setPointerCapture(){}
  contains(){return false;}
}
const id=new Map();
const dataSets=Object.fromEntries(Object.entries({mode:['turntable','scene','scan','exploded','play'],toy:['drive','wind','shatter'],driveWorld:['street','island','grid'],driveKey:['up','down','left','right','brake'],scene:['street','island'],weather:['clear','rain','snow']}).map(([k,v])=>[k,v.map(vv=>new El({[k]:vv}))]));
const selector=(s)=>{
 const m=s.match(/^\[data-([a-z-]+)(?:="([^"]+)")?\]$/);
 if(!m)return [];
 return (dataSets[m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]??[]).filter(e=> !m[2]||Object.values(e.dataset)[0]===m[2]);
};
const doc=new El();Object.assign(doc,{body:new El(),documentElement:new El(),createElement:()=>new El(),getElementById:k=>{if(!id.has(k))id.set(k,new El());return id.get(k);},querySelector:s=>selector(s)[0],querySelectorAll:selector,hidden:false});
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const snap=m=>({transform:{matrix:m,inverse:{matrix:I}}});
const view={projectionMatrix:I,transform:{inverse:{matrix:I}}};
let current;
class XRSession extends El {
 constructor(){super();this.inputSources=[{targetRaySpace:{},gamepad:{axes:[0,0],buttons:[]}}];this.visibilityState='visible';this.cb=null;this.ended=false;}
 requestReferenceSpace(){return Promise.resolve(new El());}
 updateRenderState(){}
 requestAnimationFrame(cb){this.cb=cb;}
 async end(){this.ended=true;this.fire('end');}
 render(now,hand=I,head=I,distance=NaN,jointX=0,gaze=null){
  this.cb(now,{getViewerPose:()=>({...snap(head),views:[view,view]}),getPose:space=>space?.gaze?(gaze?snap(gaze):null):(hand?snap(hand):null),
    getJointPose:key=>Number.isFinite(distance)?{transform:{position:{x:jointX+(key==='thumb-tip'?0:distance),y:0,z:0}}}:null});
 }
}
const window=new El(), desktop=new Map();
let desktopId=0;
const context=vm.createContext({document:doc,window,console,performance:{now:()=>0},isSecureContext:true,Uint8ClampedArray,Float32Array,navigator:{xr:{isSessionSupported:async()=>true,requestSession:async()=>current=new XRSession()}},XRWebGLLayer:class{constructor(){this.framebuffer={};} getViewport(){return {x:0,y:0,width:200,height:200};}},requestAnimationFrame:fn=>{desktop.set(++desktopId,fn);return desktopId;},cancelAnimationFrame:i=>desktop.delete(i)});
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 vm.runInContext(htmlScript,context,{filename:'index.html inline'});
 const driver=context.picoStackDrive;
 await flush();
 assert.equal(driver.status().world,'street');
 function stepDesktop(now){const entries=[...desktop];desktop.clear();for(const [,f] of entries)f(now);}
 window.fire('keydown',{target:{tagName:'BODY'},code:'ArrowUp',preventDefault:noop});
 for(let n=1;n<=20;n++) stepDesktop(n*16);
 assert(driver.status().speed>15);
 window.fire('keyup',{code:'ArrowUp'});
 doc.querySelector('[data-drive-world="island"]').click();
 assert.equal(driver.status().world,'island');
 vm.runInContext(fs.readFileSync(path.join(root,'xr-frame-stats.mjs'),'utf8').replace(/^export /gm,''),context);
 vm.runInContext(diorama,context,{filename:'xr-diorama.mjs'});
 vm.runInContext(xrModule,context,{filename:'xr-drive.mjs'});
 await flush();
 assert.equal(doc.getElementById('xrDrive').disabled,false);
 const old=driver.status().speed;
 doc.getElementById('xrDrive').click(); await flush();
 assert.equal(desktop.size,0);
 assert.equal(driver.status().world,'island');
 current.inputSources[0].gamepad.axes=[0,-1];
 for(let n=1;n<=10;n++) current.render(n*16);
 assert.equal(counters.viewport,20);
 assert(counters.draw>40);
 assert(counters.triangles>3000);
 const drawBeforePause=counters.draw;
 assert(driver.status().speed>old);
 // Pinch/trigger the Map action inside its actual spatial bounds.
 const hand=[...I];hand[12]=((5.5/7)-.5)*2.17;hand[13]=-.44;
 current.fire('selectstart',{frame:{getPose:()=>snap(hand)},inputSource:current.inputSources[0]});
 assert.equal(driver.status().world,'grid');
 // Visibility interruption issues no draw; subsequent frame resumes once.
 current.visibilityState='hidden';current.fire('visibilitychange');current.render(220);
 assert.equal(counters.draw,drawBeforePause);
 current.visibilityState='visible';current.render(240);
 assert(counters.draw>drawBeforePause);
 const controller=current.inputSources[0];controller.gamepad.axes=[0,0];
 const jointHand={handedness:'left',hand:new Map([['thumb-tip','thumb-tip'],['index-finger-tip','index-finger-tip']]),targetRaySpace:{}};
 current.inputSources=[jointHand]; // Raw pinch closes only after two samples and once per gesture.
 current.render(241,hand,I,.040);
 current.render(250,hand,I,.020); assert.equal(driver.status().world,'grid');
 current.render(260,hand,I,.021); assert.equal(driver.status().world,'street');
 current.render(275,hand,I,.028); assert.equal(driver.status().world,'street');
 current.render(285,hand,I,NaN); // tracking loss clears capture
 const gazeInput={targetRayMode:'gaze',targetRaySpace:{gaze:true}};
 current.inputSources=[jointHand,gazeInput];
 current.render(367,I,I,.021,0,hand); assert.equal(driver.status().world,'street');
 current.render(378,I,I,.021,0,hand); assert.equal(driver.status().world,'street');
 current.render(380,I,I,.041,0,hand);
 current.render(401,I,I,.020,0,hand); current.render(412,I,I,.020,0,hand);
 assert.equal(driver.status().world,'island');
 const transient={targetRayMode:'transient-pointer',handedness:'left',targetRaySpace:{}};
 current.fire('selectstart',{frame:{getPose:()=>snap(hand),predictedDisplayTime:413},inputSource:transient});
 assert.equal(driver.status().world,'island'); // A duplicate native gaze select must not cycle again.
 current.fire('selectend',{inputSource:transient});
 current.render(417,hand,I,.041,0,hand);
 current.inputSources=[jointHand];
 const leftHand=[...I];leftHand[12]=((.5/7)-.5)*2.17;leftHand[13]=-.44;
 current.render(420,leftHand,I,.020); current.render(430,leftHand,I,.020);
 const initialHeading=driver.spatial().heading;
 for(let t=445;t<700;t+=15)current.render(t,leftHand,I,.028);
 assert(driver.status().speed>15); assert(driver.spatial().heading<initialHeading);
 current.render(710,leftHand,I,NaN); const releaseHeading=driver.spatial().heading;
 current.render(730,leftHand,I,NaN); assert.equal(driver.spatial().heading,releaseHeading);
 const fwd=[...I];fwd[12]=((1.5/7)-.5)*2.17;fwd[13]=-.44;
 current.inputSources=[jointHand,gazeInput];
 current.render(735,fwd,I,.040,0,hand);
 current.render(740,fwd,I,.020,0,hand);current.render(750,fwd,I,.020,0,hand);
 current.render(775,fwd,I,.021,.13,hand);
 assert.equal(driver.status().world,'island'); // A deliberate hand ray on FWD wins over head facing MAP.
 current.inputSources=[jointHand];
 assert(driver.spatial().heading>releaseHeading);
 current.render(790,fwd,I,.040,.13);
 const neutralHeading=driver.spatial().heading;
 current.render(805,fwd,I,.040,.13);
 assert.equal(driver.spatial().heading,neutralHeading);
 // Aim the head through the middle of EXIT without controller input.
 const exitRay=[...I];exitRay[8]=-(((6.5/7)-.5)*2.17/2.11);exitRay[9]=.44/2.11;
 const newHand={...jointHand}; // visibility+source replacement with fingers already closed.
 controller.gamepad.axes=[0,-1];
 current.visibilityState='hidden'; current.fire('visibilitychange');
 current.fire('inputsourceschange',{removed:[jointHand],added:[newHand]});
 current.inputSources=[newHand,controller];current.visibilityState='visible';current.fire('visibilitychange');
 const beforeNeutral=driver.status().speed;
 current.render(820,fwd,I,.018);current.render(838,fwd,I,.018);current.render(856,fwd,I,.018);
 assert(driver.status().speed<beforeNeutral); // neither held pinch nor connected controller accelerates.
 current.render(875,fwd,I,.040);current.render(894,fwd,I,.040);
 const idle=driver.status().speed; current.render(914,fwd,I,.040); assert(driver.status().speed<=idle);
 const preFresh=driver.status().speed;
 current.render(929,fwd,I,.018);current.render(946,fwd,I,.018);current.render(962,fwd,I,.018);
 assert(driver.status().speed>preFresh);
 const preFallback=driver.status().speed;
 current.render(977,fwd);current.render(993,fwd);
 assert(driver.status().speed>preFallback); // controller works with no valid hand.
 current.render(1009,fwd,I,.018); const recovered=driver.status().speed;
 current.render(1025,fwd,I,.018);current.render(1041,fwd,I,.018);
 assert(driver.status().speed<recovered);
 current.inputSources=[];controller.gamepad.axes=[0,0];
 const independentTransient={...transient,handedness:'right'};
 current.fire('selectstart',{frame:{getPose:()=>snap(hand),predictedDisplayTime:1050},inputSource:independentTransient});
 assert.equal(driver.status().world,'grid');
 current.fire('selectend',{inputSource:independentTransient});
 current.render(1070,I,exitRay);
 assert.equal(current.ended,false);
 current.render(2320,I,exitRay);
 assert.equal(current.ended,true);
 assert.equal(desktop.size,1);
 assert.match(doc.getElementById('xrStatus').textContent,/已返回窗口.*P95 .*≥50 ms:/);
 vm.runInContext(`{const t=createFrameStats();t.record(0);t.record(11.1);t.interrupt();t.record(1000);t.record(1011.1);const r=t.report();if(r.intervals!==2||r.p95Ms!==11.1||r.atLeast50Ms!==0)throw new Error('pause was sampled');}`,context);
 assert.equal(driver.status().world,'grid');
 assert.equal(doc.getElementById('xrDrive').disabled,false);
 console.log('PASS: actual viewer script and XR adapter under Canvas/DOM/WebXR stubs; window acceleration and map, no double loop, stereo triangle meshes, controller drive and native select, pinch hysteresis, runtime gaze menus, duplicate event suppression, one-hand driving, explicit release after joint loss/visibility/source replacement, controller fallback only without valid hands, and dwell exit retaining map.');
})().catch(e=>{console.error(e);process.exitCode=1;});
