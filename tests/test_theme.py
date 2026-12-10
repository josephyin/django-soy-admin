import re
from html.parser import HTMLParser

from django.contrib.auth.models import Group, Permission, User
from django.test import TestCase
from django.urls import reverse
from django.utils.translation import override


class Navigation(HTMLParser):
    def __init__(self, response):
        super().__init__()
        self.links = {}
        self.in_navigation = False
        self.feed(response.content.decode())

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "nav" and attrs.get("id") == "soy-sidebar":
            self.in_navigation = True
        if tag == "a" and self.in_navigation:
            self.links[attrs["href"]] = attrs.get("aria-current")

    def handle_endtag(self, tag):
        if tag == "nav":
            self.in_navigation = False


class ThemeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.editor = User.objects.create_user("librarian", is_staff=True)
        cls.editor.user_permissions.set(Permission.objects.filter(
            content_type__app_label="auth", codename__in=["view_group", "change_group"],
        ))
        cls.group = Group.objects.create(name="Archivists")

    def setUp(self):
        self.client.force_login(self.editor)

    def test_model_list_uses_site_brand_and_permission_filtered_navigation(self):
        url = reverse("library:auth_group_changelist")
        response = self.client.get(url, {"q": "Archivists"})
        self.assertEqual(Navigation(response).links.get(url), "page")
        self.assertNotIn(reverse("library:auth_user_changelist"), Navigation(response).links)
        self.assertContains(response, "Library desk")
        self.assertContains(response, "Archivists")
        self.assertContains(response, "/static/soy_admin/theme.css")

    def test_model_change_keeps_navigation_and_saves_using_stock_admin(self):
        url = reverse("library:auth_group_change", args=[self.group.pk])
        response = self.client.get(url)
        list_url = reverse("library:auth_group_changelist")
        self.assertEqual(Navigation(response).links.get(list_url), "location")
        result = self.client.post(url, {"name": "Readers", "_save": "Save"})
        self.assertRedirects(result, list_url)
        self.group.refresh_from_db()
        self.assertEqual(self.group.name, "Readers")

    def test_popup_keeps_fields_without_shell_navigation(self):
        response = self.client.get(reverse("library:auth_group_change", args=[self.group.pk]), {"_popup": "1"})
        self.assertContains(response, 'name="name"')
        self.assertNotContains(response, 'id="soy-sidebar"')

    def test_host_can_supply_its_brand_and_navigation(self):
        url = reverse("library:auth_group_changelist")
        response = self.client.get(url, headers={"X-Library-Brand": "yes"})
        self.assertContains(response, "Book desk")
        self.assertContains(response, "/static/books.svg")
        self.assertContains(response, "Librarians")
        self.assertNotContains(response, "View site")
        self.assertEqual(Navigation(response).links[url], "page")

    def test_toolbar_and_menu_icons_respect_host_navigation(self):
        response = self.client.get(reverse("library:index"), headers={"X-Library-Brand": "yes"})
        self.assertContains(response, 'id="soy-menu-search"')
        self.assertContains(response, 'id="soy-fullscreen"')
        self.assertContains(response, 'class="soy-refresh soy-icon-button"')
        self.assertContains(response, 'icons.svg#folder_open')
        self.assertContains(response, 'icons.svg#group')
        self.assertContains(response, 'icons.svg#archive')
        self.assertContains(response, 'class="soy-direct"')
        self.assertNotContains(response, reverse("library:auth_user_changelist"))

    def test_menu_search_uses_the_active_language(self):
        with override("zh-hans"):
            response = self.client.get(reverse("library:index"))
        self.assertContains(response, 'aria-label="搜索菜单"')

    def test_login_retains_native_form_without_workspace_controls(self):
        self.client.logout()
        response = self.client.get(reverse("library:login"))
        self.assertContains(response, 'id="id_username"')
        self.assertNotContains(response, 'id="soy-menu-search"')
        self.assertNotContains(response, 'id="soy-fullscreen"')

    def test_list_tab_scope_changes_on_new_login(self):
        url = reverse("library:auth_group_changelist")

        def scope():
            page = self.client.get(url)
            match = re.search(rb'data-scope="([0-9a-f]+)"', page.content)
            self.assertIsNotNone(match)
            return match[1]

        first = scope()
        self.assertEqual(scope(), first)
        self.client.logout()
        self.client.force_login(self.editor)
        self.assertNotEqual(scope(), first)

    def test_auth_pages_share_host_brand_and_return_to_named_site(self):
        self.client.logout()
        login_url = reverse("library:login")
        destination = reverse("library:auth_group_changelist")
        headers = {"X-Library-Brand": "yes"}
        self.editor.set_password("test-pass")
        self.editor.save()
        credentials = {"username": self.editor.username, "next": destination}

        invalid = self.client.post(login_url, {**credentials, "password": "incorrect"}, headers=headers)
        self.assertTrue(invalid.context["form"].non_field_errors())
        self.assertContains(invalid, "Book desk")
        self.assertContains(invalid, 'name="next" value="%s"' % destination)

        success = self.client.post(login_url, {**credentials, "password": "test-pass"})
        self.assertRedirects(success, destination)
        with override("zh-hans"):
            logout = self.client.post(reverse("library:logout"), headers=headers)
        self.assertContains(logout, "已退出登录")
        self.assertContains(logout, 'href="%s"' % login_url)
        self.assertContains(logout, "/static/books.svg")
        self.assertNotIn("_auth_user_id", self.client.session)
