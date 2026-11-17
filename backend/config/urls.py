from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from core.site_views import PublicSiteView, RegistrarSiteSettingsView
from core.views import health_beat, health_check

admin.site.site_header = "ClearTrack administration"
admin.site.site_title = "ClearTrack admin"

urlpatterns = [
    path("admin/", admin.site.urls),  # Django's built-in database admin (developer tool, not the registrar portal)
    path("api/health/", health_check, name="health"),
    path("api/health/beat/", health_beat, name="health-beat"),
    path("api/site/", PublicSiteView.as_view(), name="site"),
    path("api/registrar/site-settings/", RegistrarSiteSettingsView.as_view(), name="site-settings"),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/", include("apps.clearances.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
