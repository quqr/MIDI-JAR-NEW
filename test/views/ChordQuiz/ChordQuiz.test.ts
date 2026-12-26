import { beforeEach, describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import i18n from "@/locales/i18n";
import zh from "@/locales/zh.json";
import ChordName from "@/components/ChordName/ChordName.vue";
import ChordQuiz from "@/views/ChordQuiz/ChordQuiz.vue";
import QuizOverview from "@/views/ChordQuiz/components/QuizOverview.vue";
import QuizSessionPanel from "@/views/ChordQuiz/components/QuizSessionPanel.vue";

async function setup(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      { path: "/chord-quiz", component: { template: "<div />" } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const pinia = createPinia();
  setActivePinia(pinia);
  const wrapper = mount(ChordQuiz, {
    global: {
      plugins: [pinia, i18n, router],
      stubs: {
        QuizSetupPanel: true,
        QuizOverview: true,
        QuizSessionPanel: true,
        QuizResultPanel: true,
      },
    },
  });
  await flushPromises();
  return { router, wrapper };
}

function exitButton(wrapper: ReturnType<typeof mount>) {
  return wrapper
    .findAll("button")
    .find((btn) => btn.text() === zh.quiz.singleChord.exit);
}

beforeEach(() => {
  localStorage.clear();
  i18n.global.locale.value = "zh";
});

describe("ChordQuiz 单和弦专项练习", () => {
  it("query.chord 启动只围绕该和弦的三道题", async () => {
    const { wrapper } = await setup("/chord-quiz?chord=C%23m7b5");
    expect(wrapper.text()).toContain(zh.quiz.singleChord.title);
    const name = wrapper.findComponent(ChordName);
    expect(name.exists()).toBe(true);
    expect(name.props("chord")).toBe("C#m7b5");

    const session = wrapper.findComponent(QuizSessionPanel);
    expect(session.exists()).toBe(true);
    expect(session.props("totalCount")).toBe(3);
    expect(session.props("question")).toMatchObject({
      kind: "notes",
      symbol: "C#m7b5",
      root: "C#",
      chordType: "m7b5",
    });
  });

  it("退出练习清空 query 并回到普通概览", async () => {
    const { router, wrapper } = await setup("/chord-quiz?chord=C%23m7b5");
    const btn = exitButton(wrapper);
    expect(btn).toBeTruthy();
    await btn!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.chord).toBeUndefined();
    expect(wrapper.text()).not.toContain(zh.quiz.singleChord.title);
    expect(wrapper.findComponent(ChordName).exists()).toBe(false);
    expect(wrapper.findComponent(QuizSessionPanel).exists()).toBe(false);
    expect(wrapper.findComponent(QuizOverview).exists()).toBe(true);
  });

  it("不支持的和弦显示提示且不进入会话", async () => {
    const { wrapper } = await setup("/chord-quiz?chord=Cmaj7%2311");
    const alert = wrapper.find('[role="alert"]');
    expect(alert.exists()).toBe(true);
    expect(alert.text()).toBe(zh.quiz.singleChord.unsupported);
    expect(wrapper.findComponent(ChordName).exists()).toBe(false);
    expect(wrapper.findComponent(QuizSessionPanel).exists()).toBe(false);
  });

  it("路由 query 变化时启动或退出专项练习", async () => {
    const { router, wrapper } = await setup("/chord-quiz");
    expect(wrapper.findComponent(ChordName).exists()).toBe(false);

    await router.push({ path: "/chord-quiz", query: { chord: "Cmaj7" } });
    await flushPromises();
    expect(wrapper.findComponent(ChordName).props("chord")).toBe("Cmaj7");
    expect(wrapper.findComponent(QuizSessionPanel).props("totalCount")).toBe(3);

    await router.push({ path: "/chord-quiz" });
    await flushPromises();
    expect(wrapper.findComponent(ChordName).exists()).toBe(false);
    expect(wrapper.findComponent(QuizSessionPanel).exists()).toBe(false);
    expect(wrapper.findComponent(QuizOverview).exists()).toBe(true);
  });

  it("提供练习设置深链入口，指向 /settings/quiz", async () => {
    const { wrapper } = await setup("/chord-quiz");
    const link = wrapper.find('[data-testid="quiz-settings-link"]');
    expect(link.exists()).toBe(true);
    expect(link.attributes("href")).toBe("/settings/quiz");
    expect(link.text()).toContain(zh.settings.quiz);
  });
});
