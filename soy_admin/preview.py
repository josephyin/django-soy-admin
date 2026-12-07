"""Opt-in, read-only previews using the registered ModelAdmin's change view."""

from django.contrib import admin
from django.contrib.admin.helpers import AdminReadonlyField
from django.contrib.admin.options import IS_POPUP_VAR
from django.contrib.admin.utils import flatten_fieldsets, quote
from django.urls import reverse
from django.utils.cache import patch_vary_headers
from django.utils.html import format_html
from django.utils.translation import gettext, gettext_lazy as _


class RecordPreviewMixin:
    change_list_template = "soy_admin/record_list.html"
    # Only these additional field names, visible list columns and existing
    # read-only fields can enter the preview. The object's fieldsets further
    # restrict that selection, including any per-request customizations.
    preview_fields = ()

    def get_list_display(self, request):
        fields = super().get_list_display(request)
        return fields if IS_POPUP_VAR in request.GET else (*fields, "record_detail")

    @admin.display(description=_("View"))
    def record_detail(self, obj):
        url = reverse(
            f"{self.admin_site.name}:{self.opts.app_label}_{self.opts.model_name}_change",
            args=[quote(obj.pk)],
        )
        return format_html('<a href="{}" class="soy-row-action" aria-haspopup="dialog" data-soy-record-link>{}</a>',
                           url, gettext("Details"))

    def render_change_form(self, request, context, **kwargs):
        response = super().render_change_form(request, context, **kwargs)
        patch_vary_headers(response, ["X-Soy-Preview"])
        if request.method != "GET" or not kwargs.get("change") or request.headers.get("X-Soy-Preview") != "1":
            return response

        adminform = response.context_data["adminform"]
        # Django marks every field read-only for a viewer, including credential
        # fields in UserAdmin. Only include fields the ModelAdmin selected.
        visible = set(self.preview_fields) | set(self.get_list_display(request)) | set(
            self.get_readonly_fields(request, adminform.form.instance)
        )
        groups = []
        for title, options in adminform.fieldsets:
            values = []
            for name in flatten_fieldsets([(title, options)]):
                if name in visible:
                    field = AdminReadonlyField(adminform.form, name, False, self)
                    if not field.field["is_hidden"]:
                        value = field.contents()
                        values.append((field.field["label"], value, len(str(value)) > 100))
            if values:
                groups.append((title, values))
        response.template_name = "soy_admin/record_detail.html"
        response.context_data["preview_groups"] = groups
        return response
