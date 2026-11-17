from django.urls import path

from . import views

urlpatterns = [
    path("login/", views.LoginView.as_view(), name="auth-login"),
    path("refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("me/avatar/", views.AvatarView.as_view(), name="auth-me-avatar"),
    path("activation/", views.ActivationRequestView.as_view(), name="auth-activation"),
    path("password/forgot/", views.ForgotPasswordView.as_view(), name="auth-password-forgot"),
    path("password/check/", views.TokenCheckView.as_view(), name="auth-password-check"),
    path("password/set/", views.SetPasswordView.as_view(), name="auth-password-set"),
    path("password/change/", views.ChangePasswordView.as_view(), name="auth-password-change"),
]
