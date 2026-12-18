from unittest.mock import patch

from django.contrib.auth.models import Group, Permission, User
from django.test import TestCase
from django.urls import reverse
from django.utils.html import escape

from .urls import site


class NativeControlTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.operator = User.objects.create_superuser(username="operator")
        cls.permissions = list(Permission.objects.filter(content_type__model="group")[:2])
        cls.group = Group.objects.create(name="Readers")
        cls.group.permissions.set(cls.permissions)
        Group.objects.create(name="Unassigned")

    def setUp(self):
        self.client.force_login(self.operator)
        self.url = reverse("library:auth_group_changelist")

    def test_search_preserves_repeated_values_and_popup_target(self):
        key = "permissions__id__exact"
        values = [str(permission.pk) for permission in self.permissions]
        with patch.object(site.get_model_admin(Group), "list_filter", ["permissions"]):
            response = self.client.get(self.url, {
                key: values, "_popup": "1", "_to_field": "id", "q": "Readers",
            })
        self.assertContains(response, 'class="soy-filter-picker"')
        self.assertContains(response, 'aria-current="true"', count=2)
        for value in values:
            self.assertContains(response, f'<input type="hidden" name="{key}" value="{value}">')
        self.assertContains(response, 'href="?_popup=1&amp;_to_field=id">2 total')
        self.assertNotContains(response, ">Unassigned<")

    def test_searchable_list_has_one_keyboard_target_and_separate_menu_search(self):
        with patch.object(site.get_model_admin(Group), "list_filter", ["permissions"]):
            response = self.client.get(self.url)
        self.assertContains(response, 'class="soy-query-panel"', count=1)
        self.assertContains(response, 'id="searchbar" data-soy-search-input', count=1)
        self.assertContains(response, 'id="soy-search-open"', count=1)
        home = self.client.get(reverse("library:index"))
        self.assertNotContains(home, "data-soy-search-input")
        self.assertContains(home, 'id="soy-search-open"', count=1)

    def test_optional_counts_are_hidden_but_filters_can_still_be_cleared(self):
        with patch.object(site.get_model_admin(Group), "list_filter", ["permissions"]):
            initial = self.client.get(self.url)
            filtered = self.client.get(self.url, {"permissions__id__exact": self.permissions[0].pk})
        self.assertNotContains(initial, 'id="changelist-filter-extra-actions"')
        self.assertNotContains(filtered, "Show counts")
        self.assertContains(filtered, "Clear all filters")

    def test_facet_and_pagination_links_keep_django_query_strings(self):
        model_admin = site.get_model_admin(Group)
        with patch.multiple(model_admin, list_filter=["permissions"], list_per_page=1):
            response = self.client.get(self.url, {"_facets": "True"})
        cl = response.context["cl"]
        self.assertContains(response, f'href="{escape(cl.remove_facet_link)}">Hide counts')
        self.assertContains(response, f'href="{escape(cl.get_query_string({"p": 2}))}"')
        self.assertContains(response, 'name="_selected_action"')
        self.assertContains(response, 'name="index"')
        self.assertContains(response, 'class="action-counter"')

    def test_custom_date_bounds_are_visible_and_reset_independently(self):
        url = reverse("library:auth_user_changelist")
        with patch.object(site.get_model_admin(User), "list_filter", ["date_joined"]):
            response = self.client.get(url, {
                "date_joined__gte": "2021-02-01T00:00:00Z", "date_joined__lt": "2021-03-01T00:00:00Z", "q": "operator",
            })
        self.assertContains(response, '<span>≥ 2021-02-01T00:00:00Z · &lt; 2021-03-01T00:00:00Z</span>')
        self.assertContains(response, 'href="?q=operator">Any date</a>')
        self.assertContains(response, 'aria-current="true"', count=1)

    def test_no_results_message_and_recovery(self):
        response = self.client.get(self.url, {"q": "unmatched"})
        self.assertContains(response, "No results found.")
        self.assertContains(response, 'href="?">2 total')

    def test_related_many_to_many_keeps_widget_and_permitted_popup(self):
        with patch.object(site.get_model_admin(User), "filter_horizontal", ["groups"]):
            response = self.client.get(reverse("library:auth_user_change", args=[self.operator.pk]))
        self.assertContains(response, 'class="selectfilter"')
        self.assertContains(response, 'id="add_id_groups"')
        self.assertContains(response, 'data-popup="yes"')
