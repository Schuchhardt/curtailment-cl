import duckdb
c=duckdb.connect(); c.execute("install httpfs; load httpfs; set threads=16; create secret (type s3, provider config, key_id '', secret '', region 'us-west-2');")
c.execute("""copy (select bbox.xmin x0,bbox.xmax x1,bbox.ymin y0,bbox.ymax y1,height,num_floors,class,sources[1].dataset src from read_parquet('s3://overturemaps-us-west-2/release/2026-12-16.0/theme=buildings/type=building/*')
 where bbox.xmin between -72.8 and -68.5 and bbox.ymin between -40.5 and -18) to 'work/site/bld.parquet'""")
print(c.execute("select src,count(*),count(height),avg(height) from 'work/site/bld.parquet' group by 1").fetchall())
