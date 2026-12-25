from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView

from apps.core.views import spa

urlpatterns = [
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/content/", include("apps.content.urls")),
    path("api/v1/progress/", include("apps.progress.urls")),
    path("api/v1/classroom/", include("apps.classroom.urls")),
    path("api/v1/admin/", include("apps.administration.urls")),
    path("api/v1/site/", include("apps.core.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("django-admin/", admin.site.urls),
    *static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT),
    # Client-side routes. API, admin, and asset paths must keep returning real 404s.
    re_path(r"^(?!api/|django-admin/|static/|media/|art/|assets/|brand/|icons/).*$", spa),
]
