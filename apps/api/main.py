from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from boundedops.api.routes_evals import router as evals_router
from boundedops.api.routes_health import router as health_router
from boundedops.api.routes_incidents import router as incidents_router
from boundedops.api.routes_runs import router as runs_router
from boundedops.config import configure_logging, get_logger, get_settings
from boundedops.data.seed_incidents import seed
from boundedops.db.database import SessionLocal, engine, init_db

configure_logging()

_log = get_logger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE run_approvals ADD COLUMN approver TEXT"))
            conn.commit()
        except OperationalError as exc:
            if "duplicate column" in str(exc).lower():
                pass
            else:
                raise
    with SessionLocal() as session:
        seed(session)
    yield


app = FastAPI(title="BoundedOps", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix="/api")
app.include_router(incidents_router, prefix="/api")
app.include_router(runs_router, prefix="/api")
app.include_router(evals_router, prefix="/api")
