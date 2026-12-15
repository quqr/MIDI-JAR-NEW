import { createRouter, createWebHashHistory, RouteRecordRaw } from "vue-router";
import AppLayout from "@/views/Layout/AppLayout.vue";
import i18n from "@/locales/i18n";
import { isMobilePlatform } from "@/utils/platform";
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
        // 设置布局会引入瀑布流设置 store（含 PixiJS 相关依赖），
        // 静态导入会把它拖进首屏；本路由已是懒加载，布局同样按需加载。
        component: () => import("@/views/Settings/Layout/SettingsLayout.vue"),
        meta: { title: "settings.title", icon: "settings" },
        redirect: { name: "settings-general" },
        children: [
          {
            path: "general",
            name: "settings-general",
            component: () =>
              import("@/views/Settings/GeneralSettings/GeneralSettings.vue"),
            meta: { title: "settings.general" },
          },
          {
            path: "cursor",
            name: "settings-cursor",
            component: () =>
              import("@/views/Settings/CursorSettings/CursorSettings.vue"),
            meta: { title: "settings.cursor" },
          },
          {
            path: "magic",
            name: "settings-magic",
            component: () =>
              import("@/views/Settings/MagicSettings/MagicSettings.vue"),
            meta: { title: "settings.magic" },
          },
          {
            path: "routing",
            name: "settings-routing",
            component: () => import("@/views/Settings/Routing/Routing.vue"),
            meta: { title: "settings.routing" },
          },
          {
            path: "notation",
            name: "settings-notation",
            component: () =>
              import("@/views/Settings/NotationSettings/NotationSettings.vue"),
            meta: { title: "settings.musicNotation" },
          },
          {
            path: "chord-dictionary",
            name: "settings-chord-dictionary",
            component: () =>
              import("@/views/Settings/ChordDictionarySettings/ChordDictionarySettings.vue"),
            meta: { title: "settings.chordDictionary" },
          },
          {
            path: "chords",
            name: "settings-chords",
            component: () =>
              import("@/views/Settings/ChordDisplaySettings/ChordDisplaySettings.vue"),
            meta: { title: "settings.chordDisplay" },
            redirect: { name: "settings-chords-index" },
            children: [
              {
                path: "",
                name: "settings-chords-index",
                component: () =>
                  import("@/views/Settings/ChordDisplaySettings/ChordDisplayList.vue"),
              },
              {
                path: ":moduleId",
                name: "settings-chords-module",
                component: () =>
                  import("@/views/Settings/ChordDisplaySettings/ChordDisplayModuleSettings.vue"),
              },
            ],
          },
          {
            path: "debug",
            name: "settings-debug",
            component: () => import("@/views/Settings/Debugger/Debugger.vue"),
            meta: { title: "settings.debugger" },
          },
          {
            path: "advanced-debug",
            name: "settings-advanced-debug",
            component: () =>
              import("@/views/Settings/AdvancedDebug/AdvancedDebug.vue"),
            meta: { title: "settings.advancedDebug" },
          },
          {
            path: "waterfall-piano",
            name: "settings-waterfall-piano",
            component: () =>
              import("@/views/WaterfallPiano/WaterfallPianoSettings.vue"),
            meta: { title: "settings.WaterfallPiano" },
          },
          {
            path: "piano",
            name: "settings-piano",
            component: () =>
              import("@/views/Settings/PianoSettings/PianoSettings.vue"),
            meta: { title: "settings.piano" },
          },
        ],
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
