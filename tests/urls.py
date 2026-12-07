from django.contrib import admin
from django.contrib.auth.models import Group, User
from django.urls import path

class LibrarySite(admin.AdminSite):
    def each_context(self, request):
        context = super().each_context(request)
        if request.headers.get("X-Library-Brand"):
            context.update(
                soy_brand_title="Book desk",
                soy_logo_url="/static/books.svg",
                show_view_on_site=False,
                soy_navigation=[{"title": "Collections", "icon": "folder_open", "items": [
                    {"title": "Librarians", "icon": "group", "link": "/desk/auth/group/"},
                ]}, {"title": "Catalogue", "icon": "archive", "direct": True, "items": [
                    {"title": "Catalogue", "link": "/catalogue/"},
                ]}],
            )
        return context


site = LibrarySite(name="library")
site.site_header = "Library desk"


@admin.register(Group, site=site)
class LibraryGroupAdmin(admin.ModelAdmin):
    search_fields = ["name"]
    list_display = ["name"]


site.register(User)
urlpatterns = [path("desk/", site.urls)]
