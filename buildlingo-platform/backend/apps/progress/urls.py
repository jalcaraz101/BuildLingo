from django.urls import path

from . import views

urlpatterns = [
    path("state/", views.StateView.as_view()),
    path("summary/", views.SummaryView.as_view()),
    path("favorites/<int:term_id>/", views.FavoriteView.as_view()),
    path("answers/", views.AnswerView.as_view()),
    path("attempts/", views.AttemptListView.as_view()),
    path("attempts/<int:pk>/", views.AttemptDetailView.as_view()),
    path("lessons/<slug:lesson>/<str:language>/", views.LessonCardView.as_view()),
    path("resume/", views.ResumeView.as_view()),
    path("mission-review/", views.MissionReviewView.as_view()),
    path("mission-review/<int:term_id>/", views.MissionReviewItemView.as_view()),
    path("missions/<int:pk>/complete/", views.MissionCompleteView.as_view()),
    path("import/", views.ImportView.as_view()),
]
