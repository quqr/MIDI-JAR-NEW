import type { RouteRecordRaw } from "vue-router";
import {
  getSettingsAliasRedirects,
  SETTINGS_BASE_PATH,
  SETTINGS_PAGES,
} from "./registry";
import type { SettingsPageDefinition } from "./types";

function toChildPath(fullPath: string): string {
  if (fullPath.startsWith(`${SETTINGS_BASE_PATH}/`)) {
    return fullPath.slice(SETTINGS_BASE_PATH.length + 1);
  }
  return fullPath;
}

/**
 * 从设置注册表生成 /settings 的子路由。
 * 路由名称、meta.title、chords 子路由与别名重定向全部由元数据派生。
 */
export function createSettingsRoutes(): RouteRecordRaw[] {
  return createSettingsRoutesFromPages(SETTINGS_PAGES);
}

/** 按给定页面定义生成子路由（导出以便测试别名/重定向生成） */
export function createSettingsRoutesFromPages(
  pages: readonly SettingsPageDefinition[],
): RouteRecordRaw[] {
  const routes: RouteRecordRaw[] = [];
  for (const page of pages) {
    const route = {
      path: page.slug,
      name: page.routeName,
      component: page.component,
      meta: { title: page.labelKey },
    } as RouteRecordRaw;
    if (page.redirect) {
      (route as { redirect?: { name: string } }).redirect = {
        name: page.redirect,
      };
    }
    if (page.children) {
      route.children = page.children.map(
        (child) =>
          ({
            path: child.slug,
            name: child.routeName,
            component: child.component,
          }) as RouteRecordRaw,
      );
    }
    routes.push(route);
  }
  const aliases =
    pages === SETTINGS_PAGES
      ? getSettingsAliasRedirects()
      : pages.flatMap((page) =>
          (page.aliases ?? []).map((alias) => ({
            path: alias,
            redirect: page.path,
          })),
        );
  for (const alias of aliases) {
    routes.push({
      path: toChildPath(alias.path),
      redirect: { path: alias.redirect },
    } as RouteRecordRaw);
  }
  return routes;
}
