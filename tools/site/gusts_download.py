import omfiles,fsspec,numpy as np,pandas as pd,sys,time,os
R='work/'; part=int(sys.argv[1])
p=pd.read_parquet(R+'rel/plants.parquet')
fs=fsspec.filesystem('s3',anon=True,client_kwargs={'region_name':'us-west-2'})
la=((p.lat+90)/.25).round().astype(int).values; lo=((p.lon+180)/.25).round().astype(int).values
a,b,c,d=la.min(),la.max()+1,lo.min(),lo.max()+1
for n in range(960+part,991,4):
    o=f'{R}site/g/{n}.npy'
    if os.path.exists(o): continue
    t=time.time(); r=omfiles.OmFileReader.from_fsspec(fs,f'openmeteo/data/copernicus_era5/wind_gusts_10m/chunk_{n}.om')
    x=np.asarray(r[a:b,c:d,:]); np.save(o,x[la-a,lo-c]); print(n,r.shape,r.chunks,round(time.time()-t),flush=True)
