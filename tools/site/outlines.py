import duckdb
c=duckdb.connect(); c.execute("install httpfs; load httpfs; install spatial; load spatial; set s3_region='us-west-2'; create secret (type s3, provider config, key_id '', secret '', region 'us-west-2'); set threads=8;")
b="s3://overturemaps-us-west-2/release/2026-12-16.0/theme=base/type=infrastructure/*"
print(c.execute(f"describe select * from read_parquet('{b}') limit 1").fetchdf()[['column_name','column_type']].to_string()[:1500])
c.execute(f"""copy (select id,subtype,class,names.primary as name,source_tags,ST_AsWKB(geometry) g from read_parquet('{b}') where bbox.xmin between -72.8 and -68 and bbox.ymin between -40.5 and -17.5 and subtype='power') to 'work/site/power.parquet'""")
print(c.execute("select class,ST_GeometryType(ST_GeomFromWKB(g)) t,count(*) from 'work/site/power.parquet' group by all order by 3 desc limit 20").fetchall())
