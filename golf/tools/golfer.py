# Turns MakeHuman's body, clothes and skeleton (all CC0, so free for anything) into golf/golfer.bin, one small file.
# Needs numpy and a copy of github.com/makehumancommunity/makehuman: python3 golf/tools/golfer.py golf/golfer.bin path/to/makehuman
import json,struct,sys,numpy as np
OUT=sys.argv[1]; D=sys.argv[2]+'/makehuman/data/'
v=[];G={};g=None
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': v.append([float(x) for x in p[1:4]])
    elif p[0]=='g': g=p[1]; G.setdefault(g,[])
    elif p[0]=='f': G[g].append([int(x.split('/')[0])-1 for x in p[1:]])
v=np.array(v)
def tgt(name,w=1):
    for l in open(D+'targets/'+name):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); v[int(a[0])]+=w*np.array([float(x) for x in a[1:4]])
for r in('african','asian','caucasian'): tgt(f'macrodetails/{r}-male-young.target',1/3)
# An athlete: muscular, lean, well proportioned and a bit taller than average
MUSCLE,LEAN,IDEAL,TALL,HEIGHT=.55,.25,.9,.3,1.85
for mu,a in(('averagemuscle',1-MUSCLE),('maxmuscle',MUSCLE)):
    for we,b in(('averageweight',1-LEAN),('minweight',LEAN)):
        tgt(f'macrodetails/universal-male-young-{mu}-{we}.target',a*b)
        tgt(f'macrodetails/proportions/male-young-{mu}-{we}-idealproportions.target',a*b*IDEAL)
        tgt(f'macrodetails/height/male-young-{mu}-{we}-maxheight.target',a*b*TALL)
for part,much in(('upperarm',.15),('lowerarm',.15)): tgt(f'measure/measure-{part}-length-incr.target',much)   # long arms, as good golfers often have
body=np.unique([i for f in G['body'] for i in f]); tall=np.ptp(v[body,1]); v*=HEIGHT*10/tall; print('was',round(tall/10,2),'m tall')
S=json.load(open(D+'rigs/default.mhskel')); W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
J={k:v[i].mean(0) for k,i in S['joints'].items()}
head=lambda b:J[S['bones'][b]['head']]; tail=lambda b:J[S['bones'][b]['tail']]
par={k:b['parent'] for k,b in S['bones'].items()}
BONES=['pelvis','sp5','sp4','sp3','sp2','sp1','neck','head']+[b+s for s in 'LR' for b in('clav','ua1','ua2','la1','la2','hand','ul1','ul2','ll1','ll2','foot','toe')]
MAP={'root':'pelvis','spine05':'sp5','spine04':'sp4','spine03':'sp3','spine02':'sp2','spine01':'sp1','neck01':'neck','neck02':'neck','neck03':'neck','head':'head'}
for s in 'LR':
    MAP.update({f'pelvis.{s}':'pelvis',f'breast.{s}':'sp2',f'clavicle.{s}':'clav'+s,f'shoulder01.{s}':'clav'+s,f'upperarm01.{s}':'ua1'+s,f'upperarm02.{s}':'ua2'+s,f'lowerarm01.{s}':'la1'+s,f'lowerarm02.{s}':'la2'+s,f'wrist.{s}':'hand'+s,f'upperleg01.{s}':'ul1'+s,f'upperleg02.{s}':'ul2'+s,f'lowerleg01.{s}':'ll1'+s,f'lowerleg02.{s}':'ll2'+s,f'foot.{s}':'foot'+s})
    for b in S['bones']:
        if b.startswith('toe') and b.endswith(s): MAP[b]='toe'+s
def m(b):
    while b not in MAP: b=par[b]
    return MAP[b]
N=len(v); w=np.zeros((N,len(BONES))); raw={}
for b,l in W.items():
    for i,x in l: w[int(i),BONES.index(m(b))]+=x
print('verts without weights:',int((w.sum(1)==0).sum()),'in tights:',sum(1 for i in {i for f in G['helper-tights'] for i in f} if w[i].sum()==0))
w/=np.maximum(w.sum(1,keepdims=True),1e-9)
# ---- The hands, closed around a grip. The angles of every finger are searched for, so that each part of it
# lies on the grip instead of beside or inside it. Lengths here are in decimetres, as in MakeHuman.
def rot(ax,a):
    ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
unit=lambda a:a/np.linalg.norm(a)
def about(R,h): M=np.eye(4); M[:3,:3]=R; M[:3,3]=h-R@h; return M
to=lambda M,p:M[:3,:3]@p+M[:3,3]
def search(f,x,step=1e-4,rounds=80):  # least squares, one small step at a time
    x=np.array(x,float); r=f(x); lam=1e-2
    for _ in range(rounds):
        Jm=np.array([(f(x+step*e)-r)/step for e in np.eye(len(x))]).T; done=True
        for _ in range(8):
            d=np.linalg.solve(Jm.T@Jm+lam*np.eye(len(x)),-Jm.T@r); n=f(x+d)
            if n@n<r@r: done=r@r-n@n<1e-10; x=x+d; r=n; lam=max(lam/4,1e-7); break
            lam*=5
        if done: break
    return x
GRIP=.12; hands={}
for s in 'LR':
    J1={f:[head(f'finger{f}-{j}.{s}') for j in(1,2,3)]+[tail(f'finger{f}-3.{s}')] for f in range(1,6)}
    wr=head(f'wrist.{s}'); mid=(J1[3][0]+J1[4][0])/2; across=unit(J1[2][0]-J1[5][0]); out=unit(mid-wr); across=unit(across-out*(across@out))
    palm=unit(np.cross(out,across)); bent=J1[3][3]-J1[3][0]; palm*=np.sign(palm@bent)
    near=lambda b,k=.5:np.array([int(i) for i,x in W[b] if x>k])
    thick={}
    for f in range(1,6):
        for j in(1,2,3):
            q=v[near(f'finger{f}-{j}.{s}')]; A,B=J1[f][j-1],J1[f][j]; u=unit(B-A); d=q-A; thick[f,j]=np.median(np.linalg.norm(d-np.outer(d@u,u),axis=1))
    # Left: across the palm, from the heel of the hand to the base of the index finger. Right: more in the fingers.
    slant,fore=(.72,-.14) if s=='L' else (.62,.05); along=unit(across+out*slant)
    flesh=np.vstack([v[near(b,.3)] for b in S['bones'] if b.endswith('.'+s) and(b.startswith('metacarpal') or b.startswith('wrist'))])
    lo,hi=0,.8
    for _ in range(30):  # as deep in the hand as the skin allows, pressed in a little
        h=(lo+hi)/2; at=mid+palm*h+out*fore; d=flesh-at; r=np.linalg.norm(d-np.outer(d@along,along),axis=1); r=r[(np.abs(d@along)<.42)]
        if np.sort(r)[8]<GRIP-.012: lo=h
        else: hi=h
    deep=h; o2=unit(out-along*(out@along)); p2=unit(palm-along*(palm@along)-o2*(palm@o2)); X={}
    off=lambda p:(lambda d:np.array([d@o2,d@p2]))(p-at)
    def fingers(save=False):
      total=0
      for f in(2,3,4,5):
        B,P2,P3,T=J1[f][:4]; ax=unit(np.cross(P2-B,palm)); over=.13 if(s=='R' and f==5) else 0  # the little finger of the right hand lies on the left one
        def pose(x,B=B,P2=P2,P3=P3,ax=ax):
            M1=about(rot(palm,x[0])@rot(ax,x[1]),B); M2=M1@about(rot(ax,x[2]),P2); return M1,M2,M2@about(rot(ax,x[3]),P3)
        def miss(x,B=B,P2=P2,P3=P3,T=T,f=f,over=over):
            M1,M2,M3=pose(x); r=[]
            for M,a,b,j in((M1,B,P2,1),(M2,P2,P3,2),(M3,P3,T,3)):
                for k,wt in((.5,1.),(.8,.5)): r.append((np.linalg.norm(off(to(M,a+(b-a)*k)))-GRIP-over-thick[f,j]*.93)/.01*wt)
            r.append((x[0])/.12); lim=((0,1.5),(.25,1.75),(.05,1.15))
            r+= [max(0,lo-x[i+1],x[i+1]-hi)/.03 for i,(lo,hi) in enumerate(lim)]; r+=[(x[2]-1.05)/.8,(x[3]-.6)/.5]
            return np.array(r)
        best=min((search(miss,[0,a,b,.6]) for a in(.3,.9) for b in(.8,1.3)),key=lambda x:miss(x)@miss(x)); total+=miss(best)@miss(best); M=pose(best)
        if not save: continue
        for j in(1,2,3): X[f'finger{f}-{j}.{s}']=M[j-1]
        ends=[np.linalg.norm(off(to(M[j],(J1[f][j]+J1[f][j+1])/2)))-GRIP-over-thick[f,j+1] for j in range(3)]
        J1[f]=J1[f][:4]+[to(M[1],(P2+P3)/2)]; print(s,'finger',f,'bends',np.degrees(best).round(),'gap mm',(np.array(ends)*100).round(1))
      return total
    # The club sits as deep in the hand as lets the fingers close best
    tries=[]
    for fore in((-.20,-.12,-.04) if s=='L' else (-.10,0,.10)):
        for more in(0,.04,.08,.12):
            at=mid+palm*(deep+more)+out*fore; tries.append((fingers()+(more/.05)**2*2,fore,more))
    c,fore,more=min(tries); at=mid+palm*(deep+more)+out*fore; print(s,'club',fore,'along the hand and',more,'off the palm, cost',round(c,1)); fingers(True)
    # The thumb: on top of the grip, a little to the side, pointing at the clubhead
    B,P2,P3,T=J1[1]; side=np.radians(28 if s=='L' else 34); spot=-o2*np.cos(side)+p2*np.sin(side); ax=unit(np.cross(P3-P2,np.cross(palm,P3-P2)*1.0)); hinge=unit(np.cross(P2-B,T-P2)) if np.linalg.norm(np.cross(unit(P2-B),unit(T-P2)))>.05 else unit(np.cross(T-P2,palm))
    def pose(x):
        n=np.linalg.norm(x[:3]); M1=about(rot(x[:3],n) if n>1e-9 else np.eye(3),B); M2=M1@about(rot(hinge,x[3]),P2); return M1,M2,M2@about(rot(hinge,x[4]),P3)
    def miss(x):
        M1,M2,M3=pose(x); r=[]
        for p,j,wt in((to(M2,P3),2,1.),(to(M3,T-(T-P3)*.2),3,1.),(to(M1,P2),2,.35)):
            q=p-at; q=q-along*(q@along)-spot*(GRIP+thick[1,j]*(.95 if wt==1 else 1.15)); r+=list(q/.012*wt)
        d=unit(to(M3,T)-to(M2,P2)); r.append((1-d@along)/.05); r+=list(np.array(x[:3])/.45); r+=[x[3]/.35,x[4]/.35]; return np.array(r)
    x=min((search(miss,g) for g in([0,0,0,0,0],[.3,0,0,.1,.1],[0,.3,0,.1,.1],[0,0,.3,.1,.1],[-.3,0,0,0,0],[0,-.3,0,0,0],[0,0,-.3,0,0])),key=lambda x:miss(x)@miss(x)); M=pose(x)
    for j in(1,2,3): X[f'finger1-{j}.{s}']=M[j-1]
    print(s,'thumb turned',np.degrees(np.linalg.norm(x[:3])).round(),'bends',np.degrees(x[3:]).round(),'off the line mm',[(np.linalg.norm(miss(x)[i:i+3])*1.2).round(1) for i in(0,3)])
    slot={f:(J1[f][4]-at)@along for f in(2,3,4,5)}
    hands[s]=dict(wrist=wr,across=across,out=out,palm=palm,at=at,along=along,slot=slot)
    acc=np.zeros((N,3)); aw=np.zeros(N)
    for b,T in X.items():
        for i,x in W[b]:
            i=int(i); acc[i]+=x*to(T,v[i]); aw[i]+=x
    t=aw>0; v[t]=acc[t]+(1-np.minimum(aw[t],1))[:,None]*v[t]
# How far from the end of the grip each hand sits: the right ring finger lies against the left index finger
hands['L']['place']=.33-hands['L']['slot'][5]; hands['R']['place']=hands['L']['place']+hands['L']['slot'][2]+.19-hands['R']['slot'][4]
for h in hands.values(): h.pop('slot')
# ---- meshes
def cc(V,F,Wt):  # one round of Catmull-Clark, so the clothes are round
    F=np.array(F); n=len(V); fp=V[F].mean(1); fw=Wt[F].mean(1); E={}
    for fi,f in enumerate(F):
        for a,b in zip(f,np.roll(f,-1)): E.setdefault((min(a,b),max(a,b)),[]).append(fi)
    ei={e:i for i,e in enumerate(E)}; ep=[];ew=[]
    Q=np.zeros_like(V);R=np.zeros_like(V);c=np.zeros(n);bd={}
    for e,fs in E.items():
        mid=(V[e[0]]+V[e[1]])/2; ep.append((mid*2+fp[fs[0]]+fp[fs[1]])/4 if len(fs)==2 else mid); ew.append((Wt[e[0]]+Wt[e[1]])/2)
        for i in e:
            R[i]+=mid; c[i]+=1
            if len(fs)<2: bd.setdefault(i,[]).append(mid)
    fc=np.zeros(n)
    for fi,f in enumerate(F):
        for i in f: Q[i]+=fp[fi]; fc[i]+=1
    nv=V.copy()
    for i in range(n):
        if not c[i]: continue
        if i in bd: nv[i]=(V[i]*6+sum(bd[i]))/(6+len(bd[i]))
        else: k=c[i]; nv[i]=(Q[i]/fc[i]+2*R[i]/k+(k-3)*V[i])/k
    P=np.vstack([nv,fp,ep]); PW=np.vstack([Wt,fw,ew]); out=[]
    for fi,f in enumerate(F):
        for k in range(4):
            a,b,d=f[k],f[(k+1)%4],f[k-1]; out.append([a,n+len(F)+ei[(min(a,b),max(a,b))],n+fi,n+len(F)+ei[(min(a,d),max(a,d))]])
    return P,np.array(out),PW
def pick(V,F,Wt,keep):
    F=np.array([f for f in F if keep(V[list(f)].mean(0),Wt[list(f)].mean(0))]); u,inv=np.unique(F,return_inverse=True); return V[u],inv.reshape(F.shape),Wt[u]
def settle(V,F,n,mask):   # plain averaging: rounds off small shapes for good
    A={}
    for f in F:
        for a,b in zip(f,np.roll(f,-1)): A.setdefault(a,set()).add(b);A.setdefault(b,set()).add(a)
    A=[list(A.get(i,[i])) for i in range(len(V))]
    for k in range(n): V=V+.5*(np.array([V[a].mean(0) for a in A])-V)*mask[:,None]
    return V
def smooth(V,F,n,mask=None):
    A={}
    for f in F:
        for a,b in zip(f,np.roll(f,-1)): A.setdefault(a,set()).add(b);A.setdefault(b,set()).add(a)
    A=[list(A.get(i,[i])) for i in range(len(V))]
    for k in range(n):
        for lam in(.5,-.52): 
            L=np.array([V[a].mean(0) for a in A])-V; V=V+lam*L*(1 if mask is None else mask[:,None])
    return V
def normals(V,F):
    n=np.zeros_like(V); T=np.vstack([F[:,[0,1,2]],F[:,[0,2,3]]]); c=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
    for k in range(3): np.add.at(n,T[:,k],c)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
B={b:i for i,b in enumerate(BONES)}
sh,el={s:head(f'upperarm01.{s}') for s in 'LR'},{s:head(f'lowerarm01.{s}') for s in 'LR'}
along=lambda p,s:np.dot(p-sh[s],el[s]-sh[s])/np.dot(el[s]-sh[s],el[s]-sh[s])
arm=lambda W,s:W[[B[x+s] for x in('ua1','ua2','la1','la2','hand')]].sum()
side=lambda p:'L' if p[0]>0 else 'R'
SLEEVE=.66; nape=head('neck01')[1]; hip=head('root')[1]; ground=v[body,1].min(); WAIST=hip+1.02; SHOE=ground+.92; parts=[]
def skin(p,q):   # bare: head and neck, forearms and hands
    s=side(p)
    return p[1]>nape-.1 and abs(p[0])<1.3 or (arm(q,s)>.5 and along(p,s)>SLEEVE-.22)
V,F,Q=pick(v,G['body'],w,skin); hd=(V[:,1]>head('head')[1]-.3)&(np.abs(V[:,0])<1.3); V=smooth(V,F,14,hd.astype(float)); parts.append((V,F,Q,0))
# ---- A cap: a dome a little outside the head, and a brim. Its own directions, tipped back a little.
crown=v[body][w[body,B['head']]>.8]; tip=np.radians(-13); brow=crown[(crown[:,1]>head('head')[1]+.2)]; C=np.array([0,head('head')[1]+.86,(brow[:,2].max()+brow[:,2].min())/2-.05])
T=np.array([[1,0,0],[0,np.cos(tip),-np.sin(tip)],[0,np.sin(tip),np.cos(tip)]]); rel=crown-C; far=np.linalg.norm(rel,axis=1); way=rel/far[:,None]
def reach(d):
    c=way@d; k=np.exp((c-1)*160)*(c>.93); return (far*k).sum()/k.sum()
CV=[];CF=[]; COLS,ROWS=40,9
ring=lambda k,up,more:C+(lambda d:d*(reach(d)+more))(T@np.array([np.sin(k)*np.cos(up),np.sin(up),np.cos(k)*np.cos(up)]))
for i in range(ROWS+1):
    up=np.radians([-3,0,11,23,35,47,59,70,80,87][i]); CV+=[ring(2*np.pi*j/COLS,up,.0 if i==0 else .075) for j in range(COLS)]
for i in range(ROWS): CF+=[[i*COLS+j,i*COLS+(j+1)%COLS,(i+1)*COLS+(j+1)%COLS,(i+1)*COLS+j] for j in range(COLS)]
top=len(CV); CV.append(np.mean(CV[ROWS*COLS:],0)+np.array([0,.01,0])); CF+=[[ROWS*COLS+j,ROWS*COLS+(j+1)%COLS,top,top] for j in range(COLS)]
n=16; wide=np.radians(64); front=T@np.array([0,-.17,1.])
for lay,drop in((0,.0),(1,-.035)):
    for m in range(4):
        for j in range(n+1):
            t=j/n*2-1; edge=ring(t*wide,np.radians(1),.05); q=edge+front*.78*(1-abs(t)**2.6)**.62*(m/3); q[1]+=drop-.16*t*t*(m/3); CV.append(q)
o=top+1; at_=lambda lay,m,j:o+lay*4*(n+1)+m*(n+1)+j
for m in range(3):
    for j in range(n): CF+=[[at_(0,m,j),at_(0,m+1,j),at_(0,m+1,j+1),at_(0,m,j+1)],[at_(1,m,j),at_(1,m,j+1),at_(1,m+1,j+1),at_(1,m+1,j)]]
CF+=[[at_(0,3,j),at_(1,3,j),at_(1,3,j+1),at_(0,3,j+1)] for j in range(n)]
CV=np.array(CV); CQ=np.zeros((len(CV),len(BONES))); CQ[:,B['head']]=1
# ---- Shirt with a short neck, trousers and shoes
def cloth(p,q):
    s=side(p)
    return not(p[1]>nape+.40 or (arm(q,s)>.5 and along(p,s)>SLEEVE))
V,F,Q=pick(v,G['helper-tights'],w,cloth); V,F,Q=cc(V,F,Q)
shirt=np.clip((V[:,1]-WAIST)/.4,0,1)*(Q[:,[B['clavL'],B['clavR'],B['sp1'],B['sp2'],B['sp3'],B['sp4'],B['sp5'],B['pelvis']]].sum(1)); V=smooth(V,F,12,shirt); n_=normals(V,F)
puff=np.where(V[:,1]>WAIST,.115,.10); neck=np.clip((V[:,1]-nape+.35)/.4,0,1); puff=puff*(1-neck)+.05*neck; puff[V[:,1]<SHOE]=.05; V=V+n_*puff[:,None]
foot=np.clip((SHOE-.12-V[:,1])/.15,0,1); V=settle(V,F,26,foot); V=V+normals(V,F)*(foot*.10)[:,None]; low=foot>0; V[low,1]=np.maximum(V[low,1],ground-.04)  # shoes: no toes, rounder, flat below
for s in 'LR':  # the trousers fall straight from the knee
    K,A=head(f'lowerleg01.{s}'),head(f'foot.{s}'); u=unit(A-K); d=V-K; t=d@u/np.linalg.norm(A-K); rad=d-np.outer(d@u,u); r_=np.linalg.norm(rad,axis=1); on=(V[:,1]>SHOE)&(t>-.25)&(np.sign(V[:,0])==np.sign(A[0]))&(t<1.15)
    k=np.clip((t+.25)/.5,0,1); k=k*k*(3-2*k); want=np.maximum(r_,.70-.05*np.clip(t,0,1)); V[on]+=(rad*((want/np.maximum(r_,1e-6)-1)*k)[:,None])[on]
o=len(V); V=np.vstack([V,CV]); Q=np.vstack([Q,CQ]); F=np.vstack([F,np.array(CF)+o]); parts.append((V,F,Q,1))
import gzip,os
P=[];WW=[];FF=[];MM=[];o=0
for V,F,Q,mat in parts:
    F=np.asarray(F); order=np.full(len(V),-1); k=0; seq=[]
    for i in F.flatten():
        if order[i]<0: order[i]=k; k+=1; seq.append(i)
    V=V[seq];Q=Q[seq];F=order[F]; P.append(V);WW.append(Q);MM.append(np.full(len(V),mat));FF.append(F+o);o+=len(V); print('part',mat,len(V),'corners',len(F),'faces')
P=np.vstack(P)/10;WW=np.vstack(WW);MM=np.concatenate(MM);F=np.vstack(FF)
top=np.argsort(-WW,1)[:,:4]; tw=np.take_along_axis(WW,top,1); tw/=tw.sum(1,keepdims=True); qw=np.round(tw*63).astype(int); qw[:,0]+=63-qw.sum(1); top[qw==0]=0
jo={'pelvis':J[S['bones']['root']['tail']],'sp5':head('spine05'),'sp4':head('spine04'),'sp3':head('spine03'),'sp2':head('spine02'),'sp1':head('spine01'),'neck':head('neck01'),'head':head('head')}
for s in 'LR': jo.update({'clav'+s:head(f'clavicle.{s}'),'ua1'+s:head(f'upperarm01.{s}'),'ua2'+s:head(f'upperarm02.{s}'),'la1'+s:head(f'lowerarm01.{s}'),'la2'+s:head(f'lowerarm02.{s}'),'hand'+s:head(f'wrist.{s}'),'ul1'+s:head(f'upperleg01.{s}'),'ul2'+s:head(f'upperleg02.{s}'),'ll1'+s:head(f'lowerleg01.{s}'),'ll2'+s:head(f'lowerleg02.{s}'),'foot'+s:head(f'foot.{s}'),'toe'+s:head(f'toe2-1.{s}')})
floor=P[:,1].min(); STEP=1/4000  # a quarter of a millimetre
meta=dict(bones=BONES,joints={k:[round(float(x)/10,4) for x in p] for k,p in jo.items()},floor=round(float(floor),4),step=STEP,verts=len(P),faces=len(F),skin=int((MM==0).sum()),marks=[round(float(x)/10,4) for x in(SHOE,WAIST-.20,WAIST,nape+.8)],hands={s:{k:round(float(q)/10,4) if k=='place' else [round(float(x)/(10 if k in('wrist','at') else 1),4) for x in q] for k,q in h.items()} for s,h in hands.items()})
j=json.dumps(meta,separators=(',',':')).encode(); j+=b' '*(-(len(j)+4)%4)
q=np.round(P/STEP).astype(int); d=np.diff(q,axis=0,prepend=0); assert abs(d).max()<32768
fi=F.flatten(); df=np.diff(fi,prepend=0); assert abs(df).max()<32768
split=lambda a:(a.astype('<i2').view('u1').reshape(-1,2).T.tobytes())  # low bytes together, high bytes together
z=lambda a:np.where(a>=0,a*2,-a*2-1).astype('<u2').view('<i2')
raw=struct.pack('<I',len(j))+j+b''.join(split(z(d[:,k])) for k in range(3))+split(z(df))+top.T.astype('u1').tobytes()+qw.T.astype('u1').tobytes()
open(OUT,'wb').write(gzip.compress(raw,9,mtime=0)); print('corners',len(P),'faces',len(F),'unpacked',len(raw),'to download',os.path.getsize(OUT))
