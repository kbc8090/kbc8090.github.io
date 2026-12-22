// Fits the arm and club dials of each swing to real golf numbers, staying as near the first guess as it can.
// The clubhead has to come back to the ball at the right angle, the elbows and wrists have to stay within reach.
// From the top folder: node golf/tools/fit.cjs. It rewrites the numbers in golf/src/2-swings.js and keeps the rest.
const fs=require('fs'),vm=require('vm');const c=vm.createContext({console,Math,Float32Array});vm.runInContext(fs.readFileSync('golf/src/1-body.js','utf8')+fs.readFileSync('golf/tools/first-guess.js','utf8')+`;this.X={V,Q,curve,smooth,body,SWING,HIT,TOP,END,RAD}`,c);const {V,curve,smooth,body,SWING,HIT}=c.X;
const b=require('zlib').gunzipSync(fs.readFileSync('golf/golfer.bin')),L=b.readUInt32LE(0),meta=JSON.parse(b.subarray(4,4+L));const pose=body(meta);const deg=x=>x*180/Math.PI,over=(x,m,s)=>Math.max(0,x-m)/s;const cl=x=>Math.max(-1,Math.min(1,x));
const clone=o=>JSON.parse(JSON.stringify(o));
function run(S,vars,goal,rounds){const get=()=>{const C={};for(const k in S)C[k]=curve(S[k]);return t=>pose(t,(k,u)=>C[k](u))};const x0=vars.map(v=>S[v[0]][v[1]][1]);const set=x=>vars.forEach((v,i)=>S[v[0]][v[1]][1]=x[i]);const res=x=>{set(x);const r=goal(get());vars.forEach((v,i)=>r.push((x[i]-x0[i])/v[2]));return r};
let x=x0.slice(),r=res(x),lam=.01;const cost=r=>r.reduce((a,b)=>a+b*b,0);const n=x.length;for(let it=0;it<rounds;it++){const Jm=x.map((_,i)=>{const y=x.slice();y[i]+=.05;return res(y).map((q,k)=>(q-r[k])/.05)});let ok=false;for(let tr=0;tr<6&&!ok;tr++){const A=[...Array(n)].map((_,i)=>[...Array(n)].map((_,j)=>Jm[i].reduce((a,q,k)=>a+q*Jm[j][k],0)+(i===j?0:0)));for(let i=0;i<n;i++)A[i][i]*=1+lam,A[i][i]+=1e-9;const g=Jm.map(J=>-J.reduce((a,q,k)=>a+q*r[k],0));for(let i=0;i<n;i++){for(let j=i+1;j<n;j++){const f=A[j][i]/A[i][i];for(let k=i;k<n;k++)A[j][k]-=f*A[i][k];g[j]-=f*g[i]}}const d=Array(n);for(let i=n-1;i>=0;i--){let s=g[i];for(let k=i+1;k<n;k++)s-=A[i][k]*d[k];d[i]=s/A[i][i]}const y=x.map((q,i)=>q+Math.max(-6,Math.min(6,d[i])));const s=res(y);if(cost(s)<cost(r)){x=y;r=s;lam=Math.max(1e-4,lam/3);ok=true}else lam*=4}if(!ok)break}set(x);return cost(r)}
const idx=(S,k,ts)=>ts.map(t=>S[k].findIndex(q=>Math.abs(q[0]-t)<1e-6));
const F=SWING.fix,O=SWING.fault;
// 1. Address: the sole on the ground, the shaft at 60 degrees
const LEN={};for(const s of'LR')LEN[s]=V.len(V.sub(meta.joints['la1'+s],meta.joints['ua1'+s]))+V.len(V.sub(meta.joints['hand'+s],meta.joints['la1'+s]));
const adr=S=>run(S,[['armLUp',0,20],['armL',0,20],['plane',0,20],['chestSide',0,12],['chestTurn',0,12]],at=>{const p=at(0);return[(p.club.head[1]-.036)/.002,(p.club.hands[0]-.035)/.004,(S.plane[0][1]-61)/2,over(V.len(V.sub(p.P.handR,p.P.ua1R))/LEN.R,.985,.002)]},25);
console.log('address',adr(F).toFixed(3));for(const k of['armLUp','armL','plane','chestSide','chestTurn'])O[k][0][1]=F[k][0][1];
const curveAll=S=>{const C={};for(const k in S)C[k]=curve(S[k]);return t=>pose(t,(k,u)=>C[k](u))};const HEAD=curveAll(F)(0).club.head;console.log('clubhead at address',HEAD.map(x=>x.toFixed(3)).join(' '));
// 2. The downswing and just after
const w=(p,s)=>{const P=p.P,f=V.norm(V.sub(P['hand'+s],P['la1'+s]));return deg(Math.acos(cl(V.dot(f,p.club.shaft))))};const need=(p,s)=>{const J=meta.joints,h=meta.hands[s];return V.len(V.sub(p.P['hand'+s],p.P['ua1'+s]))/LEN[s]};
const goal=(o)=>at=>{const r=[],h=at(HIT),d=.0015,u=V.mul(V.sub(at(HIT+d).club.head,at(HIT-d).club.head),1/(2*d));
 r.push(...V.sub(h.club.head,HEAD).map(x=>x/.0015));r.push((deg(Math.atan2(u[2],u[0]))-o.path)/.5,(deg(Math.atan2(u[1],Math.hypot(u[0],u[2])))-o.attack)/.5);
 for(const t of[1.1,1.13,1.16,1.19]){const p=at(t);r.push(...V.sub(p.club.lead,p.club.trail).map(x=>x/(t<1.12?.01:.03)))}
 for(const t of[.88,.91,.94,.97,1,1.03,1.06,1.09]){const p=at(t);r.push(over(w(p,'L'),o.hinge,4),over(w(p,'R'),118,6),over(need(p,'R'),.985,.01))}
 for(const t of[1.1,1.12,1.14,1.17,1.2]){const p=at(t);r.push(over(need(p,'L'),.99,.01),over(need(p,'R'),.99,.01))}r.push((o.S.plane.find(q=>q[0]===1.1)[1]-o.plane)/1.5);
 for(const[t,dz]of o.out){const p=at(t);r.push((p.club.head[2]-p.club.hands[2]-dz)/.03)}
 for(const[t,z]of o.hands){const p=at(t);r.push((p.club.hands[2]-z)/.03)}
 let q=null,l=null;for(let t=.87;t<1.16;t+=.015){const p=at(t).club;if(l){const v=V.sub(p.head,l.head),vh=V.sub(p.hands,l.hands);if(q){if(t<1.08){const c=(q[0][0]*v[1]-q[0][1]*v[0])/(V.len(q[0])*V.len(v)+1e-3);r.push(over(.06,c,.02))}r.push(over(V.len(q[0])*.9,V.len(v),.05)*(t<1.09));const dv=V.sub(vh,q[1]);r.push(...dv.map(x=>x/.022))}q=[v,vh]}l=p}
 return r};
const V1=S=>{const a=[];const add=(k,lo,hi,s)=>S[k].forEach((q,i)=>{if(q[0]>=lo&&q[0]<=hi)a.push([k,i,s])});add('armL',.86,1.21,9);add('armLUp',.86,1.21,9);add('club',.86,1.12,9);add('plane',.86,1.15,7);add('path',.9,1.15,6);add('armR',1.05,1.21,10);add('armRUp',1.05,1.21,10);add('chestSide',.95,1.12,2);add('hipY',1.05,1.12,.006);return a.filter(([k,i])=>!(k==='club'&&Math.abs(S.club[i][0]-HIT)<1e-6)||true)};
const goF={S:F,plane:64,path:2,attack:-4,hinge:104,out:[[1.055,-.02]],hands:[]},goO={S:O,plane:63,path:-9,attack:-5,hinge:100,out:[],hands:[]};
F.club.find(q=>q[0]===1.1)[1]=-8;O.club.find(q=>q[0]===1.1)[1]=-3;
console.time('fit');console.log('fix',run(F,V1(F),goal(goF),30).toFixed(2));console.log('fault',run(O,V1(O),goal(goO),30).toFixed(2));console.timeEnd('fit');
const rnd=S=>Object.fromEntries(Object.entries(S).map(([k,v])=>[k,v.map(([t,x])=>[t,+x.toFixed(k.startsWith('hip')&&/[XYZ]$/.test(k)||/Long/.test(k)?4:1)])]));
const f=rnd(F),o=rnd(O);const line=(k,v)=>`\t\t${k}: ${JSON.stringify(v).replace(/,/g,', ')},`;const old=fs.readFileSync('golf/src/2-swings.js','utf8'),from=old.indexOf('const OVER_THE_TOP'),to=old.indexOf('// What glows');
const text=`const OVER_THE_TOP = {\n\tfix: {\n${Object.entries(f).map(([k,v])=>line(k,v)).join('\n')}\n\t},\n};\nOVER_THE_TOP.fault = {\n\t...OVER_THE_TOP.fix,\n${Object.entries(o).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(f[k])).map(([k,v])=>line(k,v).slice(1)).join('\n')}\n};\n\n`;
fs.writeFileSync('golf/src/2-swings.js',old.slice(0,from)+text+old.slice(to));
