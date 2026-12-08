from datetime import datetime, timedelta, timezone
from hashlib import sha256
from hmac import compare_digest
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from .config import settings
from .db import get_db
from .models import User


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return pwd_context.verify(password, hashed)


def password_version(user: User) -> str:
    return sha256(user.password_hash.encode()).hexdigest()


def create_token(user: User) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode(
        {
            "sub": str(user.id),
            "tenant_id": user.tenant_id,
            "role": user.role,
            "exp": exp,
            "password_version": password_version(user),
        },
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )


def current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        user_id = int(payload["sub"])
        version = payload.get("password_version")
    except (JWTError, KeyError, ValueError):
        raise credentials_error
    user = db.get(User, user_id)
    if not user or not user.active or not isinstance(version, str) or not compare_digest(version, password_version(user)):
        raise credentials_error
    return user


def require_roles(*roles):
    def dependency(user: User = Depends(current_user)):
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return dependency
