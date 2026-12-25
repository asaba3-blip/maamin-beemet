import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({
  auth: { user: null as any, isAdmin: false },
  createGuestComment: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));
vi.mock("@/lib/guestEngagement", () => ({ createGuestComment: mocks.createGuestComment }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));

import { LessonComments } from "./LessonComments";

const LESSON_ID = "b5daf2d3-8a72-4f38-a77a-9b5a5e1a4a01";

function renderComments(ui: React.ReactElement) {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function mockComments(data: any[] = []) {
  mocks.from.mockImplementation((table: string) => {
    if (table !== "comments") throw new Error(`Unexpected table ${table}`);
    return {
      select: () => ({
        eq: () => ({ order: () => Promise.resolve({ data, error: null }) }),
      }),
      delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
    };
  });
}

describe("LessonComments guest participation", () => {
  beforeEach(() => {
    mocks.auth = { user: null, isAdmin: false };
    mocks.createGuestComment.mockReset();
    mocks.from.mockReset();
    mocks.rpc.mockReset();
    mocks.toast.mockReset();
    mockComments();
  });

  it("lets a guest comment and disables submit while saving", async () => {
    let resolveComment: (value: string) => void = () => {};
    mocks.createGuestComment.mockImplementation(() => new Promise<string>((resolve) => {
      resolveComment = resolve;
    }));
    const onCountChange = vi.fn();
    renderComments(<LessonComments lessonId={LESSON_ID} onCountChange={onCountChange} />);
    await screen.findByText("פתחו את הדיון — מה דעתכם?");

    fireEvent.change(screen.getByLabelText("שם או כינוי (אופציונלי)"), { target: { value: "דני" } });
    fireEvent.change(screen.getByLabelText("כתיבת תגובה"), { target: { value: "מחשבה חשובה" } });
    const submit = screen.getByRole("button", { name: "שלח תגובה" });
    fireEvent.click(submit);
    await waitFor(() => expect(submit).toBeDisabled());
    expect(mocks.createGuestComment).toHaveBeenCalledTimes(1);
    expect(mocks.createGuestComment).toHaveBeenCalledWith(LESSON_ID, "דני", "מחשבה חשובה");

    resolveComment("comment-id");
    await waitFor(() => expect(onCountChange).toHaveBeenCalledWith(1));
  });

  it("shows an error and does not increment the count when a guest comment fails", async () => {
    mocks.createGuestComment.mockRejectedValue(new Error("לא ניתן לשלוח את התגובה"));
    const onCountChange = vi.fn();
    renderComments(<LessonComments lessonId={LESSON_ID} onCountChange={onCountChange} />);
    await screen.findByText("פתחו את הדיון — מה דעתכם?");
    fireEvent.change(screen.getByLabelText("כתיבת תגובה"), { target: { value: "מחשבה" } });
    fireEvent.click(screen.getByRole("button", { name: "שלח תגובה" }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
    expect(onCountChange).not.toHaveBeenCalled();
  });

  it("allows an admin to remove a guest comment", async () => {
    mocks.auth = { user: { id: "admin-id" }, isAdmin: true };
    mockComments([{
      id: "comment-id",
      content: "תגובה להסרה",
      created_at: "2026-12-24T10:00:00Z",
      user_id: null,
      guest_name: "אורח",
    }]);
    const onCountChange = vi.fn();
    renderComments(<LessonComments lessonId={LESSON_ID} onCountChange={onCountChange} />);
    await screen.findByText("תגובה להסרה");
    fireEvent.click(screen.getByRole("button", { name: "מחק תגובה" }));

    await waitFor(() => expect(onCountChange).toHaveBeenCalledWith(-1));
    expect(screen.queryByText("תגובה להסרה")).not.toBeInTheDocument();
  });
});


describe("public admin replies", () => {
  it("shows replies under their parent and removes all three rows on parent deletion", async () => {
    mocks.auth = {user: {id:"admin-id"}, isAdmin:true};
    mocks.rpc.mockResolvedValue({data:[{user_id:"admin-id",display_name:"הכותב",avatar_url:null}]});
    mockComments([
      {id:"root",content:"תגובה מקורית",created_at:"2026-12-25T10:00:00Z",user_id:null,guest_name:"דני",parent_id:null},
      {id:"reply",content:"תשובה ראשונה",created_at:"2026-12-25T11:00:00Z",user_id:"admin-id",guest_name:null,parent_id:"root",is_admin_reply:true},
      {id:"reply2",content:"תשובה שנייה",created_at:"2026-12-25T12:00:00Z",user_id:"admin-id",guest_name:null,parent_id:"root",is_admin_reply:true},
    ]);
    const onCountChange=vi.fn();
    renderComments(<LessonComments lessonId={LESSON_ID} onCountChange={onCountChange}/>);
    await screen.findByText("תשובה שנייה");
    expect(screen.getAllByText("מנהל האתר")).toHaveLength(2);
    const parent=document.getElementById("comment-root")!;
    fireEvent.click(parent.querySelector('button')!);
    await waitFor(()=>expect(onCountChange).toHaveBeenCalledWith(-3));
    expect(screen.queryByText("תשובה ראשונה")).not.toBeInTheDocument();
  });
});
