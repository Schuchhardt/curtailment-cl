# Every figure of the research page and of docs/INVESTIGACION.md, in one file: web/public/research.json, plus web/public/surroundings.json per plant
import glob,json,numpy as np,pandas as pd
R='work/site/'; W='./web/public/'
k=['plant_id','month','hour']; p=pd.read_parquet(R+'../rel/plants.parquet').set_index('plant_id'); r3=lambda x:round(float(x),3)
def boot(v,c='d',n=2000):
    a=v.groupby('date')[c].agg(['sum','size']).values; i=np.random.default_rng(0).integers(0,len(a),(n,len(a))); return [r3(q) for q in np.quantile(a[i,0].sum(1)/a[i,1].sum(1),[.05,.95])]
def matched(x):
    r=x[x.gust<8].groupby(k).agg(r=('y','mean'),s=('y','size')); x=x.join(r[r.s>=2].r,on=k,how='inner'); return x.assign(d=x.y-x.r)
h=pd.read_parquet(R+'hg.parquet'); h=h[h.zenith<80]; f=h[h.status=='unrestricted']; out={}
def bins(x,B):
    m=matched(x); o=[]
    for a,b in B:
        v=m[(m.gust>a)&(m.gust<=b)]; o.append({'from_kmh':round(a*3.6),'to_kmh':None if b>50 else round(b*3.6),'loss':r3(v.d.mean()) if len(v) else None,'band':boot(v) if v.date.nunique()>2 else None,'hours':len(v),'plants':int(v.plant_id.nunique()),'days':int(v.date.nunique())})
    return o
dev=f[f.dev&~f.halfB&(f.month<='2026-03')]; B=[(8,10),(10,12.5),(12.5,60)]
out['wind']={'development':{m:bins(dev[dev['mount']==m],B) for m in('tracker','fixed')},
 'norte_grande_development':bins(dev[(dev['mount']=='tracker')&(dev.zone=='norte_grande')],B),
 'confirmation':{z:{m:bins(f[~f.dev&(f.zone==z)&(f['mount']==m)],B+[(10,60)]) for m in('tracker','fixed')} for z in('norte_grande','norte_chico','centro','sur')}}
F=matched(f[~f.halfB]); z=h[(h.status=='zero_price')&h.in_registry&h.comparable]; g=(z.available_mwh-z.injected_mwh)/1e3; rg=np.random.default_rng(0); tot=np.zeros(2000); mid=0
for (zn,m),q in z.groupby(['zone','mount']):
    for a,b in B[1:]:
        x=F[(F.zone==zn)&(F['mount']==m)&(F.gust>a)&(F.gust<=b)]; C=q[(q.gust>a)&(q.gust<=b)].observed_capacity_mw.sum()/1e5; w=x.groupby('date').d.agg(['sum','size']).values
        if C and len(w)>2: i=rg.integers(0,len(w),(2000,len(w))); tot+=C*w[i,0].sum(1)/w[i,1].sum(1); mid+=C*x.d.mean()
out['wind']['gap']={'explained_gwh':round(mid,1),'band_gwh':[round(float(q),1) for q in np.quantile(tot,[.05,.95])],'share_of_hours_windy':r3((z.gust>10).mean())}
u=pd.read_parquet(R+'u2.parquet'); u=u[(u.el>5)&(u.el<=10)]
out['hills']={'rows':[{'side':'afternoon' if pm else 'morning','hidden':l,'bias':r3(v.y.mean()),'mae':r3(v.y.abs().mean()),'hours':len(v),'plants':int(v.plant_id.nunique())} for (pm,l),v in u.groupby(['pm',pd.cut(u.hid,[-1,0,.2,.5,.99,1],labels=['0','1-20','20-50','50-99','100'])],observed=True)]}
n=u[u.hid==0]; out['near']={'rows':[{'side':'afternoon' if pm else 'morning','shaded':l,'bias':r3(v.y.mean()),'hours':len(v),'plants':int(v.plant_id.nunique())} for (pm,l),v in n.groupby(['pm',pd.cut(n.both,[-1,.001,.03,.08,.15,1],labels=['0','0-3','3-8','8-15','>15'])],observed=True)]}
def score(pat,V):
    d=pd.concat([pd.read_parquet(x) for x in glob.glob(R+pat)]); d['cap']=d.plant_id.map(p.observed_capacity_mw); d['zone']=d.plant_id.map(p.zone); lh=(pd.DatetimeIndex(d.time_utc)-pd.Timedelta(hours=4)).hour; d['mid']=(lh>=11)&(lh<=16)
    d=d[d.status.astype(str)=='unrestricted'].dropna(subset=V); o={}
    for v in V:
        d['e']=(d[v]-d.injected_mwh)/d.cap*100; pl=d.groupby('plant_id').e; Z=[]
        for _,x in d.groupby('zone'):
            a=x.assign(q=x.e*x.cap).groupby('time_utc').agg(q=('q','sum'),c=('cap','sum'),m=('mid','first')); a=a[a.c>=.25*x.drop_duplicates('plant_id').cap.sum()]; e=a.q/a.c; Z.append((e.abs().mean(),e.mean(),e[a.m].mean()))
        Z=np.mean(Z,0); o[v]={'plant':{'mae':r3(pl.apply(lambda s:s.abs().mean()).mean()),'bias':r3(pl.mean().mean()),'midday_bias':r3(d[d.mid].groupby('plant_id').e.mean().mean())},'fleet':{'mae':r3(Z[0]),'bias':r3(Z[1]),'midday_bias':r3(Z[2])}}
        if v!='base': t=d[(d.base-d[v]).abs()>.005*d.cap]; o[v]['hours_moved']={'share':round(len(t)/len(d),4),**{w:{'mae':r3(((t[c]-t.injected_mwh)/t.cap*100).abs().mean()),'bias':r3(((t[c]-t.injected_mwh)/t.cap*100).mean())} for w,c in(('before','base'),('after',v))}}
    o['plants']=int(d.plant_id.nunique()); o['hours']=len(d); return o
c=score('c_dev_*.parquet',['base','H','O','HO']); l=score('l_dev_*.parquet',['base','L']); b=c['base']
assert l['base']==b, (l['base'],b); c['L']=l['L']
def keep(v):   # the rule of docs/SITE_PROTOCOL.md
    a=c[v]; lower=all(a[w]['mae']<b[w]['mae'] for w in b); size=max(b[w]['mae']-a[w]['mae'] for w in b)>=.05; bias=all(abs(a[w][q])<=abs(b[w][q]) for w in b for q in('bias','midday_bias')); return {'error_falls':lower,'by_enough':bool(size),'bias_no_worse':bias,'kept':bool(lower and size and bias)}
for v in('H','O','HO','L'): c[v]['rule']=keep(v)
out['candidates']=c
G=pd.concat([pd.read_parquet(x) for x in glob.glob(R+'l_gap_*.parquet')]); G=G[G.status.astype(str)=='zero_price'].dropna(subset=['base','L']); out['hills']['gap']={'explained_gwh':round(float((G.base-G.L).sum()/1e3),2),'plants':int(G.plant_id.nunique()),'estimate_check':round(float(G.base.sum()/G.rel.sum()),4)}
fnd=json.load(open(R+'../rel/findings.json')); q=fnd['unregistered_gap']['curtailable']; out['gap']={'gwh':q['gap_gwh'],'band_gwh':q['interval_90_gwh']}
L=pd.read_parquet(R+'loss.parquet'); N=pd.concat([pd.read_parquet(x) for x in glob.glob(R+'near_?.parquet')]).set_index('plant_id'); H=pd.read_parquet(R+'horizon.parquet')
out['surroundings']={'plants':len(L),'mapped':int((N.kind=='outline').sum()),'hills_over_1pct':int((L.hills>1).sum()),'near_over_1pct':int((L.near>1).sum()),'median_hills':round(float(L.hills.median()),2),'median_near':round(float(L.near.median()),2),'max_hills':round(float(L.hills.max()),1),'max_near':round(float(L.near.max()),1),'hill_over_5deg':int((H[[str(x) for x in [*range(60,125,5),*range(240,305,5)]]].max(axis=1)>5).sum())}
a=pd.read_parquet(R+'u2.parquet'); e=a.y.abs(); m=e.groupby(a.plant_id).mean(); T=pd.DataFrame({'mae':m,'near':L.near,'hills':L.hills}).dropna().corr('spearman').mae
out['where']={'sun_over_20':r3(e[a.el>20].sum()/e.sum()),'hidden_hours':r3((a.hid>0).mean()),'hidden_error':r3(e[a.hid>0].sum()/e.sum()),'corr_hills':round(T.hills,2),'corr_near':round(T.near,2),'plants':len(m)}
print(json.dumps(out,indent=0,default=float)[:9000]); json.dump(out,open(W+'research.json','w'),separators=(',',':'),default=float)
s={str(i):{'h':[round(float(v),1) for v in H.loc[i].values[::2]],'hl':round(float(L.hills[i]),1),'nl':round(float(L.near[i]),1),'t':round(float(N.tree_share[i])*100),'o':int(N.kind[i]=='outline')} for i in L.index}; json.dump(s,open(W+'surroundings.json','w'),separators=(',',':'))
