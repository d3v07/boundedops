from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from boundedops.api.routes_evals import router as evals_router
from boundedops.api.routes_health import router as health_router
from boundedops.api.routes_incidents import router as incidents_router
from boundedops.api.routes_runs import router as runs_router
from boundedops.config import configure_logging
from boundedops.data.seed_incidents import seed
from boundedops.db.database import SessionLocal, init_db

configure_logging()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with SessionLocal() as session:
        seed(session)
    yield


app = FastAPI(title="BoundedOps", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix="/api")
app.include_router(incidents_router, prefix="/api")
app.include_router(runs_router, prefix="/api")
app.include_router(evals_router, prefix="/api")
