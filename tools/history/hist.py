"""Carpeta de datos históricos: importar antes que el resto del paquete."""
import sys;sys.path.insert(0,str(__import__("pathlib").Path(__file__).resolve().parents[2]))
import curtailment_cl.config as c
c.OUT=c.ROOT/"data"/"history";c.RAW=c.OUT/"raw"
from curtailment_cl.cli import month_range
MONTHS=month_range("2022-01","2025-03")
