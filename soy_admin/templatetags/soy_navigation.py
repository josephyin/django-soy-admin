from urllib.parse import urlsplit

from django import template
from django.contrib.admin.filters import DateFieldListFilter
from django.contrib.admin.views.main import SEARCH_VAR
from django.utils.crypto import salted_hmac

register = template.Library()


@register.simple_tag
def soy_unfiltered_url(cl):
    # Keep popup targeting and ordering when returning to the complete list.
    return cl.get_query_string(remove=[*cl.get_filters_params(), SEARCH_VAR])


@register.simple_tag
def soy_filter_choices(spec, choices):
    # A bookmarked date range may no longer match Django's relative presets.
    if not isinstance(spec, DateFieldListFilter) or any(choice["selected"] for choice in choices):
        return choices

    bounds = []
    for lookup, symbol in (("gte", "≥"), ("gt", ">"), ("lt", "<"), ("lte", "≤")):
        value = spec.date_params.get(spec.field_generic + lookup)
        if value:
            bounds.append(f"{symbol} {value}")
    if not bounds:
        return choices

    return [*choices, {
        "selected": True,
        "display": " · ".join(bounds),
        "query_string": "?" + spec.request.GET.urlencode(),
    }]


MENU_ICONS = frozenset("""
    home folder list person group mail confirmation_number extension folder_open widgets
    dns deployed_code new_releases package_2 code archive history grid_view verified_user
    manage_accounts upload_file payments receipt receipt_long webhook subscriptions sell
    campaign redeem casino shield pets category diamond toll inventory_2 format_list_numbered
    account_balance_wallet account_balance
""".split())


def menu_icon(name, fallback):
    return name if name in MENU_ICONS else fallback


@register.simple_tag(takes_context=True)
def soy_groups(context, home):
    """Build a display-only menu from the host's groups or Django's authorized models."""
    groups = context.get("soy_navigation")
    if groups is None:
        groups = [
            {
                "title": app["name"],
                "items": [
                    {"title": model["name"], "link": model.get("admin_url") or model.get("add_url")}
                    for model in app["models"]
                ],
            }
            for app in context.get("available_apps", ())
        ]
    path = context.request.path.rstrip("/")
    result = []
    for group in groups:
        items = []
        for item in group["items"]:
            if not item.get("link"):
                continue
            url = urlsplit(str(item["link"]))
            current = ""
            if not url.netloc and not url.scheme:
                target = url.path.rstrip("/")
                if path == target:
                    current = "page"
                elif target and target != home.rstrip("/") and path.startswith(target + "/"):
                    current = "location"
            items.append({
                "title": item["title"], "link": item["link"], "current": current,
                "icon": menu_icon(item.get("icon"), "list"),
            })
        if items:
            result.append({
                "title": group["title"], "items": items, "open": any(i["current"] for i in items),
                "direct": bool(group.get("direct") and len(items) == 1),
                "icon": menu_icon(group.get("icon"), items[0]["icon"] if group.get("direct") else "folder"),
            })
    return result


@register.simple_tag(takes_context=True)
def soy_tab_scope(context):
    request = context.request
    session_key = request.session.session_key
    if not session_key:
        return ""
    return salted_hmac("soy_admin.tabs", f"{request.user.pk}:{session_key}", algorithm="sha256").hexdigest()
