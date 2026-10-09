import { describe, expect, it } from "vitest";
import { createTimerGroup } from "@/shared/timers";

describe("createTimerGroup", () => {
  it("到时触发回调", async () => {
    const group = createTimerGroup();
    let fired = false;
    group.set(() => {
      fired = true;
    }, 5);
    expect(fired).toBe(false);
    await new Promise((r) => setTimeout(r, 30));
    expect(fired).toBe(true);
  });

  it("clearAll 取消未触发的定时器", async () => {
    const group = createTimerGroup();
    let fired = false;
    group.set(() => {
      fired = true;
    }, 20);
    group.clearAll();
    await new Promise((r) => setTimeout(r, 50));
    expect(fired).toBe(false);
  });

  it("已触发的定时器自动移出组（size 归零）", async () => {
    const group = createTimerGroup();
    group.set(() => {}, 5);
    expect(group.size).toBe(1);
    await new Promise((r) => setTimeout(r, 30));
    expect(group.size).toBe(0);
  });

  it("clearAll 不影响之后新注册的定时器", async () => {
    const group = createTimerGroup();
    group.set(() => {}, 20);
    group.clearAll();
    let fired = false;
    group.set(() => {
      fired = true;
    }, 5);
    await new Promise((r) => setTimeout(r, 30));
    expect(fired).toBe(true);
  });
});
