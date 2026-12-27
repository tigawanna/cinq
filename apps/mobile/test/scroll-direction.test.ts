import { describe, expect, it } from "vite-plus/test";
import { createScrollDirection } from "@/components/shared/ui/scroll-direction";

function list({ window = 800, content = 5000, room = 100 } = {}) {
  const direction = createScrollDirection();
  const at = (offset: number, size = window) => direction({ offset, window: size, content, room });
  at(0);
  return at;
}

describe("which way a list is scrolled", () => {
  it("goes further, and back as soon as you turn around", () => {
    const at = list();
    expect(at(10)).toBe("back");
    expect(at(60)).toBe("further");
    expect(at(900)).toBe("further");
    expect(at(890)).toBeNull();
    expect(at(870)).toBe("back");
  });

  it("ignores a finger that isn't quite still", () => {
    const at = list();
    at(900);
    for (const offset of [895, 902, 893, 900]) expect(at(offset)).not.toBe("back");
  });

  it("is back at the start", () => {
    const at = list();
    at(900);
    expect(at(0)).toBe("back");
  });

  it("ignores the spring at the end", () => {
    const at = list();
    at(4000);
    expect(at(4200)).toBe("further");
    expect(at(4290)).toBe("further");
    expect(at(4200)).toBe("further");
  });

  it("ignores a list that moves because the phone was turned", () => {
    const at = list();
    at(2000);
    expect(at(1200, 400)).toBeNull();
    expect(at(1210, 400)).toBeNull();
    expect(at(1260, 400)).toBe("further");
  });

  it("doesn't leave when only the bar's own room scrolls", () => {
    const at = list({ content: 890 });
    expect(at(80)).toBeNull();
  });
});
