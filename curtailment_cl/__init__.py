"""Independent estimate of available solar energy in Chile."""
import os

# The build runs one process per core. If each one also starts its own linear algebra threads they compete, and it takes three times longer.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
