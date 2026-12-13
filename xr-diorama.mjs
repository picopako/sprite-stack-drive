// Sprite volumes retain the original procedural palette and voxel silhouette.
const FACES=[
 [1,0,0,.82,[[1,0,0],[1,1,0],[1,0,1],[1,1,1]]],
 [-1,0,0,.75,[[0,0,1],[0,1,1],[0,0,0],[0,1,0]]],
 [0,1,0,1,[[0,1,0],[0,1,1],[1,1,0],[1,1,1]]],
 [0,-1,0,.59,[[0,0,1],[0,0,0],[1,0,1],[1,0,0]]],
 [0,0,1,.91,[[1,0,1],[1,1,1],[0,0,1],[0,1,1]]],
 [0,0,-1,.73,[[0,0,0],[0,1,0],[1,0,0],[1,1,0]]],
];
const INDICES=[0,1,2,2,1,3];
export const SCALE=.010;
const HALF_X=1.15, HALF_Z=.74;
const BY_WORLD={
  street:{ground:[.16,.20,.28], lip:[.16,.29,.37],edge:[.15,.67,.70],mark:[.87,.76,.41],props:[[24,-35,'lamp'],[86,-38,'kiosk'],[56,34,'bollard'],[108,38,'lamp']]},
  island:{ground:[.31,.46,.28],lip:[.17,.29,.19],edge:[.59,.73,.36],mark:[.60,.68,.44],props:[[22,24,'pine'],[92,34,'pine'],[58,88,'rock'],[104,98,'meadowLamp']]},
  grid:{ground:[.10,.16,.22],lip:[.11,.25,.34],edge:[.36,.73,.83],mark:[.24,.40,.49],props:[]},
};
export function meshVolume(v) {
  if(!v || v.occ.length>160000) return new Float32Array(0);
  const out=[];
  const occupied=(x,y,z)=>x>=0&&x<v.w&&y>=0&&y<v.h&&z>=0&&z<v.n&&v.occ[z*v.area+y*v.w+x];
  for(let z=0;z<v.n;z++) for(let y=0;y<v.h;y++) for(let x=0;x<v.w;x++){
    if(!occupied(x,y,z)) continue;
    const i=z*v.area+y*v.w+x;
    for(const [dx,dy,dz,shade,points] of FACES){
      if(occupied(x+dx,y+dz,z+dy)) continue;
      const s=v.emis?.[i] ? 1 : shade;
      for(const k of INDICES) {
        const p=points[k];
        out.push((x+p[0]-v.w/2)*SCALE,(z+p[1])*.009,(y+p[2]-v.h/2)*SCALE,
          v.rgb[i*3]*s/255,v.rgb[i*3+1]*s/255,v.rgb[i*3+2]*s/255);
      }
    }
  }
  return new Float32Array(out);
}
// Bounded dynamic geometry: <= 240 skids + 96 puffs + 200 ground marks.
export function createSceneBuffer() {
  return {vertices:new Float32Array(600*36),used:0,props:[],propPool:Array.from({length:36},()=>({x:0,z:0,kind:null})),ground:new Float32Array(3)};
}
function add(v,x,y,z,col) {
  const dst=v.vertices; let p=v.used;
  dst[p++]=x;dst[p++]=y;dst[p++]=z;
  dst[p++]=col[0];dst[p++]=col[1];dst[p++]=col[2];v.used=p;
}
function quad(v,x,z,h,w,d,col) {
  add(v,x,h,z,col);add(v,x+w,h,z,col);add(v,x,h,z+d,col);
  add(v,x,h,z+d,col);add(v,x+w,h,z,col);add(v,x+w,h,z+d,col);
}
function wall(v,ax,az,bx,bz,h,c) {
  add(v,ax,0,az,c);add(v,bx,0,bz,c);add(v,ax,h,az,c);
  add(v,ax,h,az,c);add(v,bx,0,bz,c);add(v,bx,h,bz,c);
}
const CURB=[.35,.40,.45], TIRE=[.08,.09,.12], SHADOW=[.12,.16,.20], PUFF=new Float32Array(3);
export function makeScene(s,out=createSceneBuffer()) {
  const skin=BY_WORLD[s.world], v=out; v.used=0; v.props.length=0;
  const mod=(n,m)=>(n%m+m)%m;
  const ground=v.ground;for(let i=0;i<3;i++)ground[i]=skin.ground[i]*(1-.22*s.night-.14*s.wet)+.22*s.snow;
  const x0=-HALF_X,z0=-HALF_Z,W=2*HALF_X,D=2*HALF_Z;
  quad(v,x0,z0,0,W,D,ground);
  wall(v,x0,HALF_Z,HALF_X,HALF_Z,-.17,skin.lip);
  wall(v,x0,z0,x0,HALF_Z,-.17,skin.lip);
  wall(v,HALF_X,z0,HALF_X,HALF_Z,-.17,skin.lip);
  wall(v,x0,z0,HALF_X,z0,-.17,skin.lip);
  const clip=(x,z,w,d,h,c)=>{
    const l=Math.max(x,x0),t=Math.max(z,z0),r=Math.min(x+w,HALF_X),b=Math.min(z+d,HALF_Z);
    if(r>l&&b>t)quad(v,l,t,h,r-l,b-t,c);
  };
  if(s.world==='street'){
    const period=1.28, offset=mod(-s.y*SCALE,period);
    for(let z=z0-period+mod(offset-z0,period);z<HALF_Z+.42;z+=period){
      clip(x0,z-.43,W,.16,.001,CURB);
      clip(x0,z+.26,W,.16,.001,CURB);
      for(let x=x0-.24+mod(-s.x*SCALE-x0,.24);x<HALF_X;x+=.24)clip(x,z,.11,.018,.002,skin.mark);
    }
  } else {
    const step=.24;
    for(let z=z0+mod(-s.y*SCALE-z0,step);z<HALF_Z;z+=step) {
      if(s.world==='grid')clip(x0,z,W,.004,.001,skin.mark);
      else for(let x=x0+mod(-s.x*SCALE-x0,step);x<HALF_X;x+=step)clip(x,z,.025,.018,.001,skin.mark);
    }
    if(s.world==='grid')for(let x=x0+mod(-s.x*SCALE-x0,step);x<HALF_X;x+=step)clip(x,z0,.004,D,.002,skin.mark);
  }
  for(let i=0;i+2<s.skids.length;i+=3) {
    const life=s.skids[i+2];
    if(life>.15)clip((s.skids[i]-s.x)*SCALE,(s.skids[i+1]-s.y)*SCALE,.02,.02,.003,TIRE);
  }
  for(let i=0;i+5<s.puffs.length;i+=6) {
    const life=s.puffs[i+5];
    if(life>.28){PUFF[0]=.34+.18*life;PUFF[1]=.40+.18*life;PUFF[2]=.47+.18*life;
      clip((s.puffs[i]-s.x)*SCALE,(s.puffs[i+1]-s.y)*SCALE,.028,.028,s.puffs[i+2]*.009,PUFF);}
  }
  quad(v,-.11,-.14,.004,.22,.28,SHADOW);
  quad(v,x0,z0,.005,W,.018,skin.edge);quad(v,x0,HALF_Z-.018,.005,W,.018,skin.edge);
  quad(v,x0,z0,.005,.018,D,skin.edge);quad(v,HALF_X-.018,z0,.005,.018,D,skin.edge);
  const props=v.props;
  const tx=Math.floor(s.x/128),ty=Math.floor(s.y/128);
  for(let ix=tx-1;ix<=tx+1;ix++)for(let iy=ty-1;iy<=ty+1;iy++)for(const [ox,oy,key] of skin.props){
    const x=(ix*128+ox-s.x)*SCALE,z=(iy*128+oy-s.y)*SCALE;
    if(Math.abs(x)<HALF_X-.12&&Math.abs(z)<HALF_Z-.12){const p=v.propPool[props.length]; p.x=x;p.z=z;p.kind=key;props.push(p);}
  }
  return v;
}
export function worldMatrix(a,x,y,z,heading=0,lean=0,out=new Float32Array(16)) {
  const c=Math.cos(heading),s=Math.sin(heading),q=Math.sin(lean),p=Math.cos(lean);
  out[0]=a.rx*c+a.fx*s;out[1]=0;out[2]=a.rz*c+a.fz*s;out[3]=0;
  out[4]=(a.fx*c-a.rx*s)*q;out[5]=p;out[6]=(a.fz*c-a.rz*s)*q;out[7]=0;
  out[8]=(a.fx*c-a.rx*s)*p;out[9]=-q;out[10]=(a.fz*c-a.rz*s)*p;out[11]=0;
  out[12]=a.x+a.rx*x+a.fx*z;out[13]=a.y+y;out[14]=a.z+a.rz*x+a.fz*z;out[15]=1;
  return out;
}
export function pinchStep(old,distance) {
  if(!Number.isFinite(distance))return {armed:false,on:false,count:0};
  // A returned/replaced hand may still be closed. Require a measured release,
  // not a missing sample, before accepting a newly closed gesture.
  if(distance>.033)return {armed:true,on:false,count:0};
  if(!old?.armed)return {armed:false,on:false,count:0};
  if(old.on)return {armed:true,on:true,count:0};
  const count=distance<.022?old.count+1:0;
  return {armed:true,on:count>=2,count};
}
