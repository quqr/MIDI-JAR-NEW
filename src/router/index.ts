import { createRouter, createWebHashHistory, RouteRecordRaw } from "vue-router";
import AppLayout from "@/views/Layout/AppLayout.vue";
import i18n from "@/locales/i18n";
import { isMobilePlatform } from "@/utils/platform";
import { createSettingsRoutes } from "@/settings/routes";
const routes: RouteRecordRaw[] = [
  {
    path: "/",
    component: AppLayout,
    redirect: "/home",
    children: [
      {
        path: "home",
        name: "home",
        component: () => import("@/views/Home.vue"),
        meta: { title: "nav.home", icon: "home" },
      },
      {
        path: "chords/:moduleId",
        name: "chord-display",
        component: () => import("@/views/ChordDisplay/ChordDisplay.vue"),
        meta: { title: "nav.chordDisplayWithId", icon: "piano" },
        props: true,
      },
      {
        path: "chord-dictionary",
        name: "chord-dictionary",
        component: () => import("@/views/ChordDictionary/ChordDictionary.vue"),
        redirect: { name: "chord-dictionary-index" },
        meta: { title: "nav.chordDictionary", icon: "dictionary" },
        children: [
          {
            path: "",
            name: "chord-dictionary-index",
            component: () =>
              import("@/views/ChordDictionary/Detail/ChordOverview.vue"),
          },
          {
            path: ":chordName",
            name: "chord-dictionary-detail",
            component: () =>
              import("@/views/ChordDictionary/Detail/ChordDetail.vue"),
          },
        ],
      },
      {
        path: "waterfall-piano",
        name: "waterfall-piano",
        component: () => import("@/views/WaterfallPiano/WaterfallPiano.vue"),
        meta: { title: "nav.WaterfallPiano", icon: "piano" },
      },
      {
        path: "chord-quiz",
        name: "chord-quiz",
        component: () => import("@/views/ChordQuiz/ChordQuiz.vue"),
        meta: { title: "nav.chordQuiz", icon: "quiz" },
      },
      {
        path: "tuner",
        name: "tuner",
        component: () => import("@/views/Tuner/Tuner.vue"),
        meta: { title: "nav.tuner", icon: "tuner" },
      },
      {
        path: "score-scroll",
        name: "score-scroll",
        component: () => import("@/views/ScoreScroll/ScoreScroll.vue"),
        meta: { title: "nav.scoreScroll", icon: "file-music" },
      },
      {
        path: "score-3d",
        name: "score-3d",
        component: () => import("@/views/Score3D/Score3D.vue"),
        meta: { title: "nav.score3d", icon: "layers" },
      },
      {
        path: "circle-of-fifths",
        name: "circle-of-fifths",
        component: () => import("@/views/CircleOfFifths/CircleOfFifths.vue"),
        meta: { title: "nav.circleOfFifths", icon: "circle-of-fifths" },
      },
      {
        path: "metronome",
        name: "metronome",
        component: () => import("@/views/Metronome/Metronome.vue"),
        meta: { title: "nav.metronome", icon: "metronome" },
      },
      {
        path: "vst",
        name: "vst",
        component: () => import("@/views/Vst/Vst.vue"),
        meta: { title: "nav.vst", icon: "plugin", desktopOnly: true },
      },
      {
        path: "scale-explorer",
        name: "scale-explorer",
        component: () => import("@/views/ScaleExplorer/ScaleExplorer.vue"),
        meta: { title: "nav.scaleExplorer", icon: "music" },
      },
      {
        path: "abc-notation",
        name: "abc-notation",
        component: () => import("@/views/AbcNotation/AbcNotation.vue"),
        meta: { title: "nav.abcNotation", icon: "file-music" },
      },
      {
        path: "satb-workbench",
        name: "satb-workbench",
        component: () => import("@/views/SatbWorkbench/SatbWorkbench.vue"),
        meta: { title: "nav.satbWorkbench", icon: "file-music" },
      },
      {
        path: "settings",
        // 设置布局与页面均为懒加载；子路由由设置注册表统一生成。
        component: () => import("@/views/Settings/Layout/SettingsLayout.vue"),
        meta: { title: "settings.title", icon: "settings" },
        redirect: { name: "settings-general" },
        children: createSettingsRoutes(),
      },
    ],
  },
  {
    path: "/:pathMatch(.*)*",
    redirect: "/",
  },
];
const router = createRouter({
  history: createWebHashHistory(),
  routes,
});
router.beforeEach((to) => {
  // VST 宿主是桌面专属（vst3-host 无法在移动端运行），移动端重定向到首页
  if (to.meta?.desktopOnly === true && isMobilePlatform()) {
    return { name: "home" };
  }
  const titleKey = to.meta?.title;
  if (titleKey && typeof titleKey === "string") {
    const translated = i18n.global.t(titleKey, {
      moduleId: to.params.moduleId as string,
    });
    document.title = translated;
  }
});
export default router;
