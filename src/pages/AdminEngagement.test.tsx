import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
const mocks = vi.hoisted(()=>({auth:{user:{id:'admin'},isAdmin:true,isLoading:false} as any,from:vi.fn(),toast:vi.fn(),insert:vi.fn(),remove:vi.fn(),rows:[] as any[]}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>mocks.auth}));
vi.mock('@/hooks/use-toast',()=>({useToast:()=>({toast:mocks.toast})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:mocks.from}}));
import AdminEngagement from './AdminEngagement';
const lesson='fabbfd69-f2a5-476e-a7ed-af03bc20d130';
function show(path="/"){render(<HelmetProvider><MemoryRouter initialEntries={[path]}><QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><AdminEngagement /></QueryClientProvider></MemoryRouter></HelmetProvider>);}
beforeEach(()=>{
 mocks.auth={user:{id:'admin'},isAdmin:true,isLoading:false};
 mocks.rows=[{id:'root',content:'שאלת הקורא',guest_name:'דני',user_id:null,lesson_id:lesson,parent_id:null,created_at:'2026-12-25T10:00:00Z'}];
 mocks.insert.mockReset();mocks.remove.mockReset();mocks.toast.mockReset();
 mocks.insert.mockImplementation(async row=>{mocks.rows.push({...row,id:'reply',created_at:'2026-12-25T11:00:00Z',is_admin_reply:true});return {error:null};});
 mocks.remove.mockImplementation(id=>{mocks.rows=mocks.rows.filter(c=>c.id!==id&&c.parent_id!==id);return {data:[{id}],error:null};});
 mocks.from.mockImplementation(table=>({
  select:()=>({order:()=>({range:async()=>({error:null,data:table==='comments'?[...mocks.rows]:table==='lessons'?[{id:lesson,title:'שיעור לבדיקה',likes_count:1}]:table==='likes'?[{id:'like',lesson_id:lesson,user_id:null,created_at:'2026-12-25T10:00:00Z'}]:[{user_id:'admin',display_name:'הכותב'}]})})}),
  insert:mocks.insert,
  delete:()=>({eq:(_:string,id:string)=>({select:()=>mocks.remove(id)})}),
 }));
});
describe('central engagement',()=>{
 it('filters likes by lesson and keeps the filter when switching to comments',async()=>{
  show('/?tab=likes&lesson=another');
  await screen.findByText('אין סימוני אהבתי');
  expect(screen.queryByRole('link',{name:'שיעור לבדיקה'})).not.toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole('tab',{name:'תגובות'}), {button:0, ctrlKey:false});
  await screen.findByText('אין תגובות להצגה');
  expect(screen.queryByText('שאלת הקורא')).not.toBeInTheDocument();
 });

 it('publishes a reply under the selected lesson and removes unanswered status',async()=>{
  show();await screen.findByText('שאלת הקורא');
  expect(screen.getByRole('link',{name:'שיעור לבדיקה'})).toHaveAttribute('href',`/lesson/${lesson}#comment-root`);
  fireEvent.click(screen.getByRole('button',{name:'השב'}));
  fireEvent.change(screen.getByLabelText('התשובה שלך'),{target:{value:'תשובת המנהל'}});
  fireEvent.click(screen.getByRole('button',{name:'פרסם תשובה'}));
  await screen.findByText('תשובת המנהל');
  expect(mocks.insert).toHaveBeenCalledWith({content:'תשובת המנהל',lesson_id:lesson,user_id:'admin',parent_id:'root'});
  expect(screen.queryByText('ממתינה לתשובה')).not.toBeInTheDocument();
 });
 it('keeps a failed reply in the editor and does not show it as published',async()=>{
  mocks.insert.mockResolvedValue({error:new Error('failed')});show();await screen.findByText('שאלת הקורא');
  fireEvent.click(screen.getByRole('button',{name:'השב'}));fireEvent.change(screen.getByLabelText('התשובה שלך'),{target:{value:'לא נשמר'}});fireEvent.click(screen.getByRole('button',{name:'פרסם תשובה'}));
  await waitFor(()=>expect(mocks.toast).toHaveBeenCalled());
  expect(screen.getByLabelText('התשובה שלך')).toHaveValue('לא נשמר');
  expect(screen.getByText('ממתינה לתשובה')).toBeInTheDocument();
 });
 it('requires confirmation before deleting a comment',async()=>{
  show();await screen.findByText('שאלת הקורא');fireEvent.click(screen.getByRole('button',{name:/^מחק$/}));
  expect(mocks.remove).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'מחק לצמיתות'}));
  await waitFor(()=>expect(screen.queryByText('שאלת הקורא')).not.toBeInTheDocument());
  expect(mocks.remove).toHaveBeenCalledWith('root');
 });
});
