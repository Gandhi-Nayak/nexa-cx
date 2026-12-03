from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from .config import settings


database_url = make_url(settings.database_url).set(drivername="postgresql+psycopg")
engine = create_engine(database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    import os
    from sqlalchemy import select
    from sqlalchemy.orm import Session
    from .models import Tenant, User
    from .security import hash_password

    with engine.begin() as connection:
        connection.execute(text("SELECT pg_advisory_xact_lock(58314102)"))
        Base.metadata.create_all(bind=connection)
        with Session(bind=connection) as db:
            email = os.environ["NEXA_ADMIN_EMAIL"]
            if db.scalar(select(User.id).where(User.email == email)) is None:
                tenant = db.scalar(select(Tenant).where(Tenant.name == "NEXA Demo Tenant"))
                if tenant is None:
                    tenant = Tenant(name="NEXA Demo Tenant")
                    db.add(tenant)
                    db.flush()
                db.add(User(
                    tenant_id=tenant.id,
                    name="Nexa Admin",
                    email=email,
                    password_hash=hash_password(os.environ["NEXA_ADMIN_PASSWORD"]),
                    role="admin",
                ))
                db.commit()
