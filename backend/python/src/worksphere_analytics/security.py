from __future__ import annotations

import hmac
from fastapi import Header, HTTPException, status


def make_service_auth_dependency(expected_token: str):
    def require_service_token(x_service_token: str | None = Header(default=None)) -> None:
        if len(expected_token) < 32:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                                detail="Service authentication is not configured.")
        if not x_service_token or not hmac.compare_digest(x_service_token, expected_token):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                                detail="Valid service credentials are required.")
    return require_service_token
