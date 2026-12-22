import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { Chord } from "tonal";
import ChordName from "@/components/ChordName/ChordName.vue";

function text(wrapper: ReturnType<typeof mount>): string {
  return wrapper.text().replace(/\s+/g, "");
}

describe("ChordName", () => {
  it("preferred 使用 chord.symbol：BmMaj7 不再显示成 Bm/ma7", () => {
    const wrapper = mount(ChordName, {
      props: { chord: Chord.get("BmMaj7") },
    });
    expect(text(wrapper)).toBe("BmMaj7");
    expect(wrapper.html()).not.toContain("m/ma7");
    expect(wrapper.find("sup").text()).toBe("Maj7");
  });

  it("preferred 保留 chord.symbol 的写法：BM7 显示 BM7，Bmaj7 显示 Bmaj7", () => {
    expect(text(mount(ChordName, { props: { chord: Chord.get("BM7") } }))).toBe(
      "BM7",
    );
    expect(
      text(mount(ChordName, { props: { chord: Chord.get("Bmaj7") } })),
    ).toBe("Bmaj7");
  });

  it("可直接传和弦符号字符串（内部解析为 tonal Chord）", () => {
    const wrapper = mount(ChordName, { props: { chord: "BmMaj7" } });
    expect(text(wrapper)).toBe("BmMaj7");
  });

  it("无法解析的符号不渲染任何内容", () => {
    const wrapper = mount(ChordName, { props: { chord: "not-a-chord" } });
    expect(wrapper.text()).toBe("");
  });

  it("short / symbol 别名写法保持不变", () => {
    const chord = Chord.get("Bdim7");
    expect(
      text(mount(ChordName, { props: { chord, notation: "short" } })),
    ).toBe("B°7");
    expect(
      text(mount(ChordName, { props: { chord, notation: "symbol" } })),
    ).toBe("Bo7");
  });

  it("升降号在渲染时转为 ♭ / ♯", () => {
    const wrapper = mount(ChordName, { props: { chord: "Bm7b5" } });
    expect(text(wrapper)).toBe("Bm7♭5");
  });
});
