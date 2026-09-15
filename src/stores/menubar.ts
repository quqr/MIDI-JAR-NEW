import { defineStore } from "pinia";
import { ref } from "vue";
import type { IconName } from "@/components/Icon/types";

export interface MenubarItem {
  label: string;
  icon?: IconName;
  action: () => void;
  disabled?: boolean;
  checked?: boolean;
  divider?: boolean;
}

/** macOS 风格菜单栏的页内菜单注册表：路由页面在挂载时经
 *  setPageMenu 注册、onUnmounted 前经 clearPageMenu 注销。 */
export const useMenubarStore = defineStore("menubar", () => {
  const pageTitle = ref("");
  const items = ref<MenubarItem[]>([]);
  function setPageMenu(title: string, menuItems: MenubarItem[]) {
    pageTitle.value = title;
    items.value = menuItems;
  }
  function clearPageMenu() {
    pageTitle.value = "";
    items.value = [];
  }
  return { pageTitle, items, setPageMenu, clearPageMenu };
});
