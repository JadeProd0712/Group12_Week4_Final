from django.urls import path

from . import profile_views, temp_password_views, views

urlpatterns = [
    path("login/", views.LoginView.as_view(), name="auth-login"),
    path("refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("me/avatar/", views.AvatarView.as_view(), name="auth-me-avatar"),
    path("me/email/", profile_views.RegistrarEmailView.as_view(), name="auth-me-email"),
    path("me/email/request/", profile_views.StudentEmailRequestView.as_view(), name="auth-me-email-request"),
    path("change-password-required/", temp_password_views.ChangePasswordRequiredView.as_view(), name="auth-change-required"),
    path("me/email/confirm/", profile_views.EmailConfirmView.as_view(), name="auth-me-email-confirm"),
    path("activation/", views.ActivationRequestView.as_view(), name="auth-activation"),
    path("password/forgot/", views.ForgotPasswordView.as_view(), name="auth-password-forgot"),
    path("password/check/", views.TokenCheckView.as_view(), name="auth-password-check"),
    path("password/set/", views.SetPasswordView.as_view(), name="auth-password-set"),
    path("password/change/", views.ChangePasswordView.as_view(), name="auth-password-change"),
]
