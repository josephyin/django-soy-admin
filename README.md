# django-soy-admin

一个基于 Django 原生 Admin 的轻量主题，适用于 Django 6.1.x 和 Python 3.12 及以上。它保留 ModelAdmin 的搜索、排序、筛选、原生表单、操作和权限检查，使用服务端模板和本地静态文件。页面沿用 Soybean Admin 默认纵向布局的 220px 侧栏、56px 顶栏、44px 页签栏、6px 圆角及主题色 `#646cff`。

## 安装

在 Django 项目的虚拟环境中安装主题。

```sh
python -m pip install django-soy-admin
```

开发主题本身时，在源码目录运行 `python -m pip install -e .`。

在 `INSTALLED_APPS` 中把 `soy_admin` 放在 `django.contrib.admin` 前。使用标准的 Django Admin 中间件和模板设置，启用 `APP_DIRS` 以及 `request`、`auth` 和 `messages` 三个上下文处理器。生产部署按项目原有静态文件流程运行 `python manage.py collectstatic`。已注册的 ModelAdmin 随即使用主题，无需迁移数据库或编译前端资源。

已有模型也可以直接注册，例如在图书管理项目的 `admin.py` 中加入以下代码。

```python
from django.contrib import admin
from .models import Book


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ["title", "author", "in_print"]
    search_fields = ["title", "author"]
    list_filter = ["in_print"]
```

此例假定 `Book.title` 和 `Book.author` 为文本字段，`Book.in_print` 为布尔字段。可运行的示例位于 `tests/urls.py`，它把 Django 自带的 Group 模型注册到独立 AdminSite 并启用按名称搜索。

## 控件与构建

控件使用 Soybean Admin 2.1.0 原项目锁定的 Naive UI 2.44.1 和 Vue 3.5.29。Django 负责表单、权限、分页链接和接口请求。浏览器通过同一个 `NConfigProvider` 挂载控件，使用 Soybean 的默认颜色、6px 圆角和当前语言、明暗主题。选择、清空和表单校验会同步到原字段。

Python 包已包含编译后的 `naive-controls.js` 和第三方许可证，日常开发、部署与离线使用只需正常提供 Django 静态文件。修改控件源码后，从本主题目录构建并一并发布生成的静态文件。

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm run build
```

普通单选、多选、搜索联想、日期时间、按钮、状态标签和分页使用 Naive UI。列表直接使用 Django 返回的筛选和分页链接。详情在浏览器原生对话框中使用 `NCard`，保留焦点管理及 Django 表单提交。宿主自行注册的 AJAX Select2 或专用关系选择器可继续使用其原有组件。关闭 JavaScript 后仍可使用 Django 表单和原始链接。

## 主题接口

- `AdminSite.site_header` 和 `site_title` 提供默认品牌文字和浏览器标题。可在 `AdminSite.each_context()` 中传入 `soy_brand_title` 和 `soy_logo_url` 来指定侧栏标题和本地标识图。设定 `show_view_on_site=False` 可隐藏账号菜单中的“查看站点”。
- 侧栏默认取自当前请求的 `available_apps`。宿主可传入 `soy_navigation`，形如 `[{"title": "馆藏", "items": [{"title": "图书", "link": "/desk/catalog/book/"}]}]`。宿主应先按当前用户的权限筛选每个条目。空列表表示不显示分组。分组和条目均可用 `icon` 指定本地 SVG 图标，名称见 `static/soy_admin/icons.svg`。例如，分组可用 `folder_open`，用户条目可用 `person`。单入口分组可设 `direct=True`，侧栏会以分组标题直接链接到该条目。
- 打开过的侧栏页面出现在页签中。宿主可用 `soy_tab_title` 指定当前页签标题。页签在同一浏览器标签页和登录会话内保留，经当前菜单重新校验。仅保存菜单路径以及数字分页、排序参数，不保存搜索词、筛选值、记录标题或详情地址。关闭当前页签会返回相邻页签，已没有其他页签时返回首页。
- 在有关键词输入框的列表上按 `/` 或 `Ctrl/⌘ K`，可立即输入新的查询词，回车提交。自定义列表在主搜索输入框上标记 `data-soy-search-input` 即可使用。顶栏的菜单搜索可用 `Ctrl/⌘ Shift K` 打开。在没有列表搜索框的页面也可以用 `Ctrl/⌘ K`。菜单支持上下键选择、回车打开和 Esc 关闭。手机可直接点顶栏的放大镜。
- 主题按钮沿用 Django 的浅色、深色和跟随系统三种模式。窄屏显示抽屉式导航，桌面侧栏可以折叠到 64px。
- 标准列表自动将 `list_filter` 排成带标签的筛选区。展开字段可查看选项和 Django 计算的数量，按 Esc 可收起。模型自定义的筛选模板仍由 Django 渲染。搜索提交会保留重复的筛选参数和关联对象弹窗的目标字段。
- 宿主的列表和表单样式可以引用 `--soy-control-height` 和 `--soy-panel-padding` 统一控件高度与面板留白，行内操作链接可以使用 `soy-row-action` 类。定义见 `static/soy_admin/controls.css`。
- 自定义页面可继承 `soy_admin/base_site.html` 并填充 Django 的 `content` 等标准块。可用的主题块有 `soy_brand`、`soy_navigation`、`soy_header_tools` 和 `soy_tabs`。视觉变量位于 `static/soy_admin/theme.css` 中的 `.soy-admin`。
- 在同时启用其他主题的项目里，可用单独的 DjangoTemplates 引擎渲染试点页面。模板搜索路径按宿主定制模板、此包的 `templates`、Django 自带 Admin 的 `templates` 顺序设置，保持工作站点所需的上下文处理器。指定 `TemplateResponse.using` 来选中引擎，并保留 AdminSite 的 `request.current_app` 以支持其他站点命名空间。可从 `soy_admin/change_list.html`、`soy_admin/change_form.html` 继承标准列表及表单。宿主需要为使用第三方专用标签或 widget 的页面保留对应的模板引擎。

业务模型可通过 `class BookAdmin(RecordPreviewMixin, admin.ModelAdmin)` 在列表上显示详情弹窗，混入类从 `soy_admin.preview` 导入。弹窗复用原对象的查看权限，默认显示详情表单里同时属于列表或只读字段的内容。可用 `preview_fields = ("description",)` 增加希望直接预览的字段。完整表单及其保存、文件上传等操作保留原入口。

## 验证

在源码目录和装有 Django 的虚拟环境中运行以下命令。测试使用内存 SQLite 数据库，覆盖普通 ModelAdmin、查看权限、命名站点、原生保存、弹窗、宿主品牌及页签登录隔离。

```sh
python -m django test tests --settings tests.settings
```

## 授权

主题的视觉参考来自 Soybean Admin 的默认配置和页面布局。上游版权为 Copyright (c) 2021 Soybean。本包使用 MIT 许可，完整许可文本见 LICENSE。Django 模板相关的 BSD 许可见 LICENSE-Django。前端依赖的版权声明和许可全文位于 soy_admin/static/soy_admin/third-party-licenses.txt。
