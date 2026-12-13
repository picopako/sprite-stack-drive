import {createSceneBuffer,makeScene,meshVolume,pinchStep,worldMatrix} from './xr-diorama.mjs';
import {createFrameStats} from './xr-frame-stats.mjs';

const button = document.getElementById('xrDrive');
const label = document.getElementById('xrStatus');
const driver = globalThis.picoStackDrive;
const KEYS = ['left','up','down','right','brake','cycle','exit'];
const LABELS = ['◄ 左','FWD 前进','▼ 倒车','► 右','DRIFT 漂移','MAP 场景','EXIT 退出'];
const CELL = 1 / KEYS.length;
const DEPTH = 1.89;
const MENU_DEPTH = 2.11;
const TABLE_Y = -.82;
const WIDTH = 2.17;
const MENU_H = .34;
const MENU_BOTTOM = -.56;
let session = null;
let busy = false;

function setLabel(message) { label.textContent = message; }
function compile(gl, type, text) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, text);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}
function initGL(gl) {
  const vertex = compile(gl, gl.VERTEX_SHADER,
    'attribute vec2 a_pos; varying vec2 uv; uniform mat4 p; void main(){uv=vec2(a_pos.x,1.0-a_pos.y);gl_Position=p*vec4(a_pos,0.0,1.0);}');
  const fragment = compile(gl, gl.FRAGMENT_SHADER,
    'precision mediump float; varying vec2 uv; uniform sampler2D image; void main(){gl_FragColor=texture2D(image,uv);}');
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.deleteShader(vertex); gl.deleteShader(fragment);
  gl.useProgram(program);
  const location = gl.getAttribLocation(program, 'a_pos');
  const transform = gl.getUniformLocation(program, 'p');
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,1,0,0,1,1,1]), gl.STATIC_DRAW);

  gl.clearColor(.024,.038,.061,1);
  const colorProgram=gl.createProgram();
  const cv=compile(gl,gl.VERTEX_SHADER,
    'attribute vec3 xyz;attribute vec3 rgb;uniform mat4 p;varying vec3 col;void main(){col=rgb;gl_Position=p*vec4(xyz,1.0);}');
  const cf=compile(gl,gl.FRAGMENT_SHADER,
    'precision mediump float;varying vec3 col;void main(){gl_FragColor=vec4(col,1.0);}');
  gl.attachShader(colorProgram,cv);gl.attachShader(colorProgram,cf);gl.linkProgram(colorProgram);
  gl.deleteShader(cv);gl.deleteShader(cf);
  if(!gl.getProgramParameter(colorProgram,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(colorProgram));
  const pos=gl.getAttribLocation(colorProgram,'xyz'), color=gl.getAttribLocation(colorProgram,'rgb');
  const proj=gl.getUniformLocation(colorProgram,'p');
  const surface={buffer:gl.createBuffer(),count:0}, meshes=new WeakMap();
  gl.bindBuffer(gl.ARRAY_BUFFER,surface.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,600*36*4,gl.DYNAMIC_DRAW);
  function uploadColor(slot,data,usage) {
    gl.bindBuffer(gl.ARRAY_BUFFER,slot.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,usage);
    slot.count=data.length/6;
    return slot;
  }
  function volume(data,previous) {
    if(!data)return null;
    if(meshes.has(data))return meshes.get(data);
    const slot=uploadColor({buffer:previous?.buffer??gl.createBuffer()},meshVolume(data),gl.STATIC_DRAW);
    meshes.set(data,slot);
    return slot;
  }
  function drawColor(slot,matrix) {
    if(!slot?.count)return;
    gl.useProgram(colorProgram);gl.bindBuffer(gl.ARRAY_BUFFER,slot.buffer);
    gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(color);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12);
    gl.uniformMatrix4fv(proj,false,matrix);
    gl.drawArrays(gl.TRIANGLES,0,slot.count);
    gl.disableVertexAttribArray(pos);gl.disableVertexAttribArray(color);
  }
  function texture() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  let menuAllocated=false;
  function upload(tex, src) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if(menuAllocated)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,src);
    else {gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);menuAllocated=true;}
  }
  function draw(tex,matrix) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniformMatrix4fv(transform,false,matrix);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    gl.disableVertexAttribArray(location);
  }
  return {menu:texture(),upload,draw,volume,drawColor,stage:scene=>{
    gl.bindBuffer(gl.ARRAY_BUFFER,surface.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,scene.vertices.subarray(0,scene.used));
    surface.count=scene.used/6;
    return surface;
  }};
}
// Column-major output = a × b. Operands are never aliased.
function multiply(out,a,b) {
  for(let j=0;j<4;j++) for(let i=0;i<4;i++) {
    out[j*4+i]=a[i]*b[j*4]+a[4+i]*b[j*4+1]+a[8+i]*b[j*4+2]+a[12+i]*b[j*4+3];
  }
}
function getAnchor(matrix) {
  const x=-matrix[8], z=-matrix[10], length=Math.hypot(x,z);
  const fx=length > .001 ? x/length : 0, fz=length > .001 ? z/length : -1;
  return {fx,fz,rx:-fz,rz:fx,x:matrix[12]+fx*DEPTH,y:matrix[13],z:matrix[14]+fz*DEPTH};
}
function model(a,bottom,height) {
  return new Float32Array([
    a.rx*WIDTH,0,a.rz*WIDTH,0, 0,height,0,0, a.fx,0,a.fz,0,
    a.x-a.rx*WIDTH/2,a.y+bottom,a.z-a.rz*WIDTH/2,1,
  ]);
}
function getHit(matrix,a) {
  if (!matrix || !a) return -1;
  const dx=-matrix[8],dy=-matrix[9],dz=-matrix[10];
  const dot=dx*a.fx+dz*a.fz;
  if(dot <= 0.01) return -1;
  const t=((a.x-matrix[12])*a.fx+(a.z-matrix[14])*a.fz)/dot;
  if(t <= 0) return -1;
  const x=(matrix[12]+t*dx-a.x)*a.rx+(matrix[14]+t*dz-a.z)*a.rz;
  const y=matrix[13]+t*dy-a.y;
  const u=x/WIDTH+.5, v=(y-MENU_BOTTOM)/MENU_H;
  if(u<0||u>=1||v<(150-112)/150||v>(150-51)/150) return -1;
  return Math.floor(u/CELL);
}
function drawMenu(canvas,status,hover,dwell,controls,aim,releaseHint) {
  const ctx=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
  ctx.fillStyle='#121d2d';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#64d3ce';ctx.fillRect(0,0,w,4);
  ctx.fillStyle='#d1edf0';ctx.font='bold 24px monospace';
  const world={street:'01  NEON STREET  霓虹街',island:'02  MEADOW  草甸',grid:'03  GRID  网格'}[status.world];
  ctx.fillText(world,16,35);
  ctx.fillStyle=status.drifting?'#ffb76f':'#eef7f0';ctx.textAlign='right';
  ctx.fillText(String(status.speed).padStart(2,'0')+' px/s'+(status.drifting?'   DRIFT':''),w-16,35);
  ctx.textAlign='left';
  for(let i=0;i<LABELS.length;i++) {
    const x=i*w*CELL+5, hot=i===hover, on=controls[KEYS[i]]||(i===0&&controls.steer<0)||(i===3&&controls.steer>0);
    ctx.fillStyle=on?'#a8eee0':hot?'#315b60':i===6?'#512f3d':'#233a4b';
    ctx.fillRect(x,51,w*CELL-10,61);
    ctx.fillStyle=on?'#112d32':'#eefff2';ctx.textAlign='center';ctx.font='bold 21px system-ui';
    ctx.fillText(LABELS[i],x+(w*CELL-10)/2,89);
    if(i===6&&dwell>0) {ctx.fillStyle='#ffb76f';ctx.fillRect(x,106,(w*CELL-10)*dwell,6);}
    ctx.textAlign='left';
  }
  ctx.fillStyle='#b5c7d7';ctx.font='18px system-ui';
  ctx.fillText(releaseHint ? 'Open fingers before pinching again  请松开手指，再次捏合' : aim===2
    ? 'Head Aim + pinch 头部瞄准后捏合  ·  Pinch FWD + slide hand 捏住前进并横移手'
    : 'Point / Head Aim + pinch 指向或头部瞄准后捏合  ·  Slide hand 横移手转向',16,140);
}
async function playXR() {
  if (busy || session || !driver) return;
  busy=true; button.disabled=true;
  setLabel('Opening Full Space… · 正在进入全空间…');
  const output=document.createElement('canvas');
  const gl=output.getContext('webgl',{xrCompatible:true,alpha:false,antialias:false});
  if(!gl) {setLabel('WebGL unavailable. Windowed mode remains playable. · 仍可用窗口模式。');busy=false;button.disabled=false;return;}
  let ownsLoop=false;
  const stats=createFrameStats();
  const held=new Map(), tracked=new Map(), nativeActive=new Set();
  let cleanUp=()=>{};
  const reset=()=>{
    cleanUp();
    held.clear();tracked.clear();nativeActive.clear();
    stats.interrupt();
    if(ownsLoop) {driver.stop();ownsLoop=false;}
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    session=null;busy=false;button.disabled=false;
  };
  try {
    // Call synchronously from the original click before awaiting browser compatibility.
    session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','hand-tracking']});
    const active=session;
    // Prefer 90 Hz when the runtime explicitly offers it; lack of support is not fatal.
    if(active.supportedFrameRates?.includes(90)&&active.updateTargetFrameRate)
      active.updateTargetFrameRate(90).catch(()=>{});
    let ended=false;
    active.addEventListener('end',()=>{
      ended=true;
      const r=stats.report();
      reset();
      setLabel(r.intervals ? `Windowed mode · 已返回窗口 | XR: ${r.fps.toFixed(1)} callbacks/s · P95 ${r.p95Ms?.toFixed(1)??">5000"} ms · ≥50 ms: ${r.atLeast50Ms}/${r.intervals}` : 'Windowed mode · 已返回窗口');
    },{once:true});
    await gl.makeXRCompatible();
    if(ended) return;
    const renderer=initGL(gl);
    const layer=new XRWebGLLayer(active,gl,{alpha:false,antialias:false,framebufferScaleFactor:document.getElementById("xrQuality")?.value==="performance" ? .68 : .85});
    active.updateRenderState({baseLayer:layer,depthNear:.1,depthFar:30});
    let reference;
    try {reference=await active.requestReferenceSpace('local-floor');} catch {reference=await active.requestReferenceSpace('local');}
    if(ended) return;
    const menu=document.createElement('canvas');
    menu.width=1024; menu.height=150;
    const controls={left:false,up:false,down:false,right:false,brake:false,steer:0};
    const vp=new Float32Array(16), transform=new Float32Array(16);
    const sceneBuffer=createSceneBuffer(), objects=Array.from({length:37},()=>({mesh:null,matrix:new Float32Array(16)}));
    const controlsKeys=Object.keys(controls);
    const knownRawHands=new WeakSet(), trackedSides=new Set();
    let validHand=false;
    let lastSpeed=0, lastSpeedAt=-Infinity, frameAt=null, lastMenuAction=-Infinity, frameGaze=-1;
    let anchor=null,hud=null,tableMatrix=null,menuMatrix=null,exitStart=null,lastMenu=null,car=null,carSource=null;
    function close() {active.end().catch(()=>{});}
    function visibility() { stats.interrupt(); held.clear(); tracked.clear(); nativeActive.clear(); exitStart=null;frameAt=null;frameGaze=-1;lastMenuAction=-Infinity;validHand=false; }
    function referenceReset() { visibility(); anchor=null; }
    function action(input,hit,now) {
      if(hit>=5){
        // Some runtimes surface the same pinch as both joints and a transient gaze
        // select. Menus act once, and never leave an unintended throttle capture.
        if(now-lastMenuAction<95)return;
        lastMenuAction=now;
        for(const source of held.keys())if(source.hand||source.targetRayMode==='transient-pointer')held.delete(source);
        if(hit===5)driver.cycle();else close();
      } else if(hit>=0)held.set(input,hit);
    }
    function target(frame,input) {
      try {return frame.getPose(input.targetRaySpace,reference)?.transform.matrix;} catch {return null;}
    }
    function pinchSample(frame,input) {
      if(!input.hand || !frame.getJointPose)return null;
      const thumb=input.hand.get('thumb-tip'), index=input.hand.get('index-finger-tip');
      if(!thumb || !index)return null;
      try {
        const a=frame.getJointPose(thumb,reference)?.transform.position;
        const b=frame.getJointPose(index,reference)?.transform.position;
        if(!a||!b)return null;
        const distance=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
        return Number.isFinite(distance)?{distance,x:(a.x+b.x)/2,z:(a.z+b.z)/2}:null;
      } catch { return null; }
    }
    active.addEventListener('visibilitychange',visibility);
    reference.addEventListener('reset',referenceReset);
    cleanUp=()=>reference.removeEventListener('reset',referenceReset);
    active.addEventListener('inputsourceschange',e=>{for(const input of e.removed){held.delete(input);tracked.delete(input);nativeActive.delete(input);}});
    active.addEventListener('selectstart',e=>{
      if(active.visibilityState!=='visible')return;
      // Raw hand joints or native select, never both for the same close gesture.
      // Native/transient sources are retained where the runtime exposes only select.
      const input=e.inputSource;
      if(nativeActive.has(input)||knownRawHands.has(input)||pinchSample(e.frame,input))return;
      const runtimeAim=input.targetRayMode==='gaze'||input.targetRayMode==='transient-pointer';
      // Never let a system alias of a tracked hand bypass its release-to-rearm gate.
      // Side-less native events are ambiguous once a joint-tracked hand is known.
      const side=input.handedness||'none';
      if(runtimeAim&&(trackedSides.has(side)||side==='none'&&trackedSides.size))return;
      if(validHand&&input.gamepad)return;
      nativeActive.add(input);
      const hit=getHit(target(e.frame,input),hud);
      action(e.inputSource,runtimeAim&&hit<0&&frameGaze>=5?frameGaze:hit,e.frame.predictedDisplayTime??frameAt??performance.now());
    });
    active.addEventListener('selectend',e=>{nativeActive.delete(e.inputSource);if(!tracked.get(e.inputSource)?.on)held.delete(e.inputSource);});
    driver.start(); ownsLoop=true;
    function loop(now,frame) {
      if(ended) return;
      active.requestAnimationFrame(loop);
      if(active.visibilityState!=='visible') {if(frameAt!==null)visibility();return;}
      const pose=frame.getViewerPose(reference);
      if(!pose) {visibility();return;}
      if(!anchor) {
        anchor=getAnchor(pose.transform.matrix);
        const delta=MENU_DEPTH-DEPTH;
        hud={...anchor,x:anchor.x+anchor.fx*delta,z:anchor.z+anchor.fz*delta};
        tableMatrix=worldMatrix(anchor,0,TABLE_Y,0);
        menuMatrix=model(hud,MENU_BOTTOM,MENU_H);
      }
      for(const key of controlsKeys) controls[key]=false;
      controls.steer=0;
      const dt=frameAt===null?1/90:Math.min(.05,Math.max(0,(now-frameAt)/1000));
      frameAt=now;
      const head=getHit(pose.transform.matrix,hud);
      // WebXR "gaze" means a viewer-/head-facing target ray, not eye tracking.
      // Keep it separate from transient system selection and explicit hand pointing.
      let gazeAvailable=false;frameGaze=-1;
      for(const input of active.inputSources)if(input.targetRayMode==='gaze'){
        const ray=target(frame,input);
        if(ray){gazeAvailable=true;frameGaze=getHit(ray,hud);if(frameGaze>=0)break;}
      }
      const menuFocus=(gazeAvailable?frameGaze:head);
      let hover=menuFocus, handDriving=false, handHover=false, handRayFocus=-1, releaseHint=false;
      validHand=false;
      for(const input of active.inputSources) {
        const pointer=target(frame,input);
        const rayHit=getHit(pointer,hud);
        const handHit=rayHit>=0?rayHit:(menuFocus>=0?menuFocus:head);
        if(input.hand&&rayHit>=0)handRayFocus=rayHit;
        const sample=pinchSample(frame,input);
        const previous=tracked.get(input);
        if(sample){
          const pinching=pinchStep(previous,sample.distance);
          knownRawHands.add(input);trackedSides.add(input.handedness||'none');
          validHand=true;releaseHint ||= !pinching.armed;
          const lateral=sample.x*anchor.rx+sample.z*anchor.rz;
          pinching.origin=previous?.on?previous.origin:lateral;
          tracked.set(input,pinching);
          pinching.steer=previous?.on?previous.steer:0;
          if(!previous?.on&&pinching.on&&!nativeActive.has(input))action(input,handHit,now);
          if(previous?.on&&!pinching.on)held.delete(input);
          if(pinching.on&&held.get(input)===1){
            const d=lateral-pinching.origin;
            const steer=Math.sign(d)*Math.min(1,Math.max(0,(Math.abs(d)-.027)/.10));
            pinching.steer+=(steer-pinching.steer)*(1-Math.exp(-dt*26));
            controls.steer=pinching.steer;
          }
        }else if(previous){
          tracked.delete(input);held.delete(input);
        }
        if(!pointer&&!input.hand){held.delete(input);continue;}
        const hit=input.hand?handHit:rayHit;
        if(input.hand&&hit>=0){hover=hit;handHover=true;}
        else if(hit>=0&&!handHover&&(input.targetRayMode!=='gaze'||hover<0))hover=hit;
        // Pinch/trigger stays captured on one control until release; accidental head
        // motion does not interrupt a drift. A lone hand can drive and steer at once.
        const key=KEYS[held.get(input)];
        if((!input.gamepad||input.hand)&&key&&key in controls) {
          controls[key]=true;
          if(input.hand||input.targetRayMode==='transient-pointer'||input.targetRayMode==='gaze'){
            handDriving=true;
            if(key==='left'||key==='right'||key==='brake')controls.up=true;
          }
        }
      }
      for(const input of active.inputSources){
        if(!input.hand&&input.gamepad) {
          if(validHand||handDriving){held.delete(input);continue;}
          const pointer=target(frame,input);
          const hit=getHit(pointer,hud);
          const key=KEYS[held.get(input)];
          if(key&&key in controls)controls[key]=true;
          const axes=input.gamepad.axes, n=axes.length;
          if(n>=2) {
            const x=axes[n-2];
            if(!controls.steer&&Math.abs(x)>.23)controls.steer=Math.sign(x)*(Math.abs(x)-.23)/.77;
            controls.up ||= axes[n-1]<-.23; controls.down ||= axes[n-1]>.23;
          }
          if(hit<0) controls.brake ||= Boolean(input.gamepad.buttons[0]?.pressed);
        }
      }
      exitStart=head===6&&!handDriving&&(handRayFocus<0||handRayFocus===6)&&(!gazeAvailable||frameGaze===6)?(exitStart??now):null;
      const dwell=exitStart===null?0:Math.min(1,(now-exitStart)/1250);
      if(dwell>=1) { close(); return; }
      stats.record(now);
      driver.frame(now,controls); // one simulation update for the entire stereo frame
      const spatial=driver.spatial(), scene=makeScene(spatial,sceneBuffer);
      const surface=renderer.stage(scene);
      if(spatial.car!==carSource){car=renderer.volume(spatial.car,car);carSource=spatial.car;}
      let objectCount=0;
      for(const p of scene.props){
        const instance=objects[objectCount++];
        instance.mesh=renderer.volume(spatial.props[p.kind]);
        worldMatrix(anchor,p.x,TABLE_Y,p.z,0,0,instance.matrix);
      }
      if(car){
        const instance=objects[objectCount++];instance.mesh=car;
        worldMatrix(anchor,0,TABLE_Y+.006+Math.min(.045,Math.abs(spatial.bounce)*.013),0,spatial.heading-Math.PI/2,spatial.lean*.055,instance.matrix);
      }
      const status=driver.status();
      if(now-lastSpeedAt>=100){lastSpeed=status.speed;lastSpeedAt=now;}
      status.speed=lastSpeed;
      const mask=(controls.left?1:0)|(controls.up?2:0)|(controls.down?4:0)|(controls.right?8:0)|(controls.brake?16:0);
      const aim=gazeAvailable?2:1;
      const menuKey=`${releaseHint}:${aim}:${status.world}:${status.speed}:${status.drifting}:${hover}:${Math.round(dwell*20)}:${mask}:${Math.sign(controls.steer)}`;
      if(menuKey!==lastMenu){drawMenu(menu,status,hover,dwell,controls,aim,releaseHint);renderer.upload(renderer.menu,menu);lastMenu=menuKey;}
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      for(const view of pose.views) {
        const rect=layer.getViewport(view);
        gl.viewport(rect.x,rect.y,rect.width,rect.height);
        multiply(vp,view.projectionMatrix,view.transform.inverse.matrix);
        multiply(transform,vp,tableMatrix);
        renderer.drawColor(surface,transform);
        for(let i=0;i<objectCount;i++) {
          const o=objects[i];multiply(transform,vp,o.matrix);
          renderer.drawColor(o.mesh,transform);
        }
        multiply(transform,vp,menuMatrix);
        renderer.draw(renderer.menu,transform);
      }
    }
    active.requestAnimationFrame(loop);
    setLabel('Full Space active · 全空间运行中');
  } catch(error) {
    if(session) {
      const active=session;
      await active.end().catch(()=>{});
    }
    // An end handler may already have reset the page.
    if(busy) reset();
    console.warn('WebXR could not start:', error);
    setLabel('Could not enter Full Space. Try again or play in the window. · 全空间未能启动，可重试或继续窗口模式。');
  }
}
button.addEventListener('click',playXR);
if(globalThis.isSecureContext&&navigator.xr&&driver)
  navigator.xr.isSessionSupported('immersive-vr').then(supported=>{
    button.disabled=!supported;
    setLabel(supported?'Immersive driving available · 可进入沉浸驾驶':'No immersive WebXR here. Windowed mode is ready. · 可用窗口模式。');
  }).catch(()=>setLabel('Immersive support could not be checked. · 可用窗口模式。'));
else setLabel('Full Space needs an HTTPS WebXR browser. · 全空间需要 HTTPS 和 WebXR；窗口模式可用。');
