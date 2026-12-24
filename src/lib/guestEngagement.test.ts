import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeMock = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: invokeMock } },
}));

import { createGuestComment, getGuestId, setGuestLike } from "./guestEngagement";

const LESSON_ID = "b5daf2d3-8a72-4f38-a77a-9b5a5e1a4a01";

describe("guest engagement", () => {
  beforeEach(() => {
    window.localStorage.clear();
    invokeMock.mockReset();
  });

  it("reuses one random guest id in the browser", () => {
    const first = getGuestId();
    const second = getGuestId();
    expect(first).toMatch(/^[0-9a-f-]{36}$/i);
    expect(second).toBe(first);
  });

  it("adds a guest like and uses the server result", async () => {
    invokeMock.mockResolvedValue({ data: { isLiked: true, likesCount: 4 }, error: null });
    const result = await setGuestLike(LESSON_ID, true);
    expect(invokeMock).toHaveBeenCalledWith("guest-engagement", {
      body: expect.objectContaining({ action: "set_like", lessonId: LESSON_ID, shouldLike: true }),
    });
    expect(result).toEqual({ isLiked: true, likesCount: 4 });
  });

  it("removes a guest like", async () => {
    invokeMock.mockResolvedValue({ data: { isLiked: false, likesCount: 3 }, error: null });
    const result = await setGuestLike(LESSON_ID, false);
    expect(invokeMock).toHaveBeenCalledWith("guest-engagement", {
      body: expect.objectContaining({ action: "set_like", shouldLike: false }),
    });
    expect(result).toEqual({ isLiked: false, likesCount: 3 });
  });

  it("does not turn a failed guest comment into success", async () => {
    invokeMock.mockResolvedValue({ data: null, error: new Error("failed") });
    await expect(createGuestComment(LESSON_ID, "אורח", "מחשבה")).rejects.toThrow("failed");
  });
});
