from django.urls import path

from . import views

urlpatterns = [
    path("meta/", views.MetaView.as_view()),
    path("terms/", views.TermListView.as_view()),
    path("vocabulary/", views.VocabularyView.as_view()),
    path("glossary/", views.GlossaryView.as_view()),
    path("practice/", views.PracticeView.as_view()),
    path("translate/", views.TranslateView.as_view()),
]
