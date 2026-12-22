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
tgt('macrodetails/universal-male-young-averagemuscle-averageweight.target')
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
# ---- close the hands around a grip: curl every finger joint about the knuckle line
def rot(ax,a):
    ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
hands={}
for s in 'LR':
    k1,k4=head(f'finger2-1.{s}'),head(f'finger5-1.{s}'); wr=head(f'wrist.{s}'); mid=(head(f'finger3-1.{s}')+head(f'finger4-1.{s}'))/2
    across=k1-k4; across/=np.linalg.norm(across)      # from the little finger to the index finger
    out=mid-wr; out/=np.linalg.norm(out)               # from the wrist to the fingers
    palm=np.cross(out,across)*(1 if s=='L' else -1); palm/=np.linalg.norm(palm)
    # the palm faces where the fingers already bend to
    if np.dot(palm,tail(f'finger3-3.{s}')-head(f'finger3-1.{s}')-out*np.dot(out,tail(f'finger3-3.{s}')-head(f'finger3-1.{s}')))<0: palm=-palm
    curl=np.cross(out,palm); curl/=np.linalg.norm(curl)
    hands[s]=dict(wrist=wr,across=across,out=out,palm=palm,knuckles=mid)
    A={'2':(62,70,40),'3':(66,74,42),'4':(70,76,42),'5':(74,74,40)}
    X={}
    for f,ang in A.items():
        T=np.eye(4)
        for j,a in enumerate(ang):
            b=f'finger{f}-{j+1}.{s}'; h=head(b); R=rot(curl,np.radians(a)); M=np.eye(4); M[:3,:3]=R; M[:3,3]=h-R@h; T=T@M; X[b]=T.copy()
    # The thumb lies along the grip
    h=head(f'finger1-1.{s}'); now=tail(f'finger1-3.{s}')-h; now/=np.linalg.norm(now)
    want=across*.80+out*.36+palm*.42; want/=np.linalg.norm(want); ax=np.cross(now,want); R=rot(ax,np.arccos(np.clip(now@want,-1,1)))
    M=np.eye(4); M[:3,:3]=R; M[:3,3]=h-R@h
    half=rot(ax,np.arccos(np.clip(now@want,-1,1))*.45); M1=np.eye(4); M1[:3,:3]=half; M1[:3,3]=h-half@h
    k=head(f'finger1-2.{s}'); k2=half@k+M1[:3,3]; M2=np.eye(4); M2[:3,:3]=R; M2[:3,3]=k2-R@k
    X[f'finger1-1.{s}']=M1; X[f'finger1-2.{s}']=M2; X[f'finger1-3.{s}']=M2
    new=v.copy(); acc=np.zeros((N,3)); aw=np.zeros(N)
    for b,T in X.items():
        for i,x in W[b]:
            i=int(i); acc[i]+=x*(T[:3,:3]@v[i]+T[:3,3]); aw[i]+=x
    t=aw>0; v[t]=acc[t]+(1-np.minimum(aw[t],1))[:,None]*v[t]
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
SLEEVE=.62; parts=[]
def skin(p,q):   # bare: head and neck, forearms and hands
    s=side(p)
    return p[1]>6.35 and abs(p[0])<1.3 or (arm(q,s)>.5 and along(p,s)>SLEEVE-.22)
V,F,Q=pick(v,G['body'],w,skin); hd=(V[:,1]>7.3)&(np.abs(V[:,0])<1.3); V=smooth(V,F,14,hd.astype(float)); parts.append((V,F,Q,0))
def cloth(p,q):
    s=side(p)
    return not(p[1]>6.75 or (arm(q,s)>.5 and along(p,s)>SLEEVE))
V,F,Q=pick(v,G['helper-tights'],w,cloth); V,F,Q=cc(V,F,Q); n=normals(V,F)
puff=np.where(V[:,1]>1.2,.10,.13)+np.where(V[:,1]<-7.2,.02,0); V=V+n*puff[:,None]; parts.append((V,F,Q,1))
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
meta=dict(bones=BONES,joints={k:[round(float(x)/10,4) for x in p] for k,p in jo.items()},floor=round(float(floor),4),step=STEP,verts=len(P),faces=len(F),skin=int((MM==0).sum()),hands={s:{k:[round(float(x)/(10 if k in('wrist','knuckles') else 1),4) for x in q] for k,q in h.items()} for s,h in hands.items()})
j=json.dumps(meta,separators=(',',':')).encode(); j+=b' '*(-(len(j)+4)%4)
q=np.round(P/STEP).astype(int); d=np.diff(q,axis=0,prepend=0); assert abs(d).max()<32768
fi=F.flatten(); df=np.diff(fi,prepend=0); assert abs(df).max()<32768
split=lambda a:(a.astype('<i2').view('u1').reshape(-1,2).T.tobytes())  # low bytes together, high bytes together
z=lambda a:np.where(a>=0,a*2,-a*2-1).astype('<u2').view('<i2')
raw=struct.pack('<I',len(j))+j+b''.join(split(z(d[:,k])) for k in range(3))+split(z(df))+top.T.astype('u1').tobytes()+qw.T.astype('u1').tobytes()
open(OUT,'wb').write(gzip.compress(raw,9,mtime=0)); print('corners',len(P),'faces',len(F),'unpacked',len(raw),'to download',os.path.getsize(OUT))
