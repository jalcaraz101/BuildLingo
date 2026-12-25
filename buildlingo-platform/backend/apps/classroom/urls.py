from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("students", views.StudentViewSet, basename="student")
router.register("assignments", views.AssignmentViewSet, basename="assignment")

urlpatterns = [
    path("", include(router.urls)),
    path("analytics/", views.AnalyticsView.as_view()),
    path("report.csv", views.ReportView.as_view()),
    path("my/assignments/", views.MyAssignmentsView.as_view()),
    path("my/assignments/<int:pk>/start/", views.StartAssignmentView.as_view()),
    path("my/feedback/", views.MyFeedbackView.as_view()),
    path("my/instructors/", views.MyInstructorsView.as_view()),
]
