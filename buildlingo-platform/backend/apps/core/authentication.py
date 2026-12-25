from rest_framework.authentication import SessionAuthentication


class SessionAuthentication401(SessionAuthentication):
    """Return 401 (not 403) when signed out so the client can tell the two apart."""

    def authenticate_header(self, request):
        return "Session"
