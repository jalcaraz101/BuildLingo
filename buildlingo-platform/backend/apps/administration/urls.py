from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("users", views.UserViewSet, basename="managed-user")
router.register("roster", views.RosterViewSet, basename="roster")
router.register("terms", views.TermViewSet, basename="managed-term")
router.register("blocks", views.PageBlockViewSet, basename="block")

urlpatterns = [
    path("overview/", views.OverviewView.as_view()),
    path("site/", views.SiteSettingsView.as_view()),
    path("audit/", views.AuditLogView.as_view()),
    path("export/vocabulary.csv", views.VocabularyExportView.as_view()),
    path("export/artwork.csv", views.ArtworkExportView.as_view()),
    path("", include(router.urls)),
]
