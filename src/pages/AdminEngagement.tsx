import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { commentSchema } from '@/lib/validation';
import { commentThreads } from '@/lib/commentThreads';
import type { Tables } from '@/integrations/supabase/types';

// Stable primary-key ordering makes successive pages deterministic.
async function allRows<T>(load: (start: number, end: number) => PromiseLike<{data: T[] | null; error: unknown}>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await load(start, start + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) return rows;
  }
}
const time = (value: string) => {
  const date = new Date(value);
  return `תאריך: ${date.toLocaleDateString('he-IL', {timeZone:'Asia/Jerusalem'})} · שעה: ${date.toLocaleTimeString('he-IL', {timeZone:'Asia/Jerusalem', hour:'2-digit', minute:'2-digit', hour12:false})}`;
};

export default function AdminEngagement() {
  const { user, isAdmin, isLoading } = useAuth();
  const { toast } = useToast();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const search = params.get('search') || '';
  const lessonFilter = params.get('lesson') || 'all';
  const unanswered = params.get('unanswered') === 'true';
  const tab = params.get('tab') === 'likes' ? 'likes' : 'comments';
  const setParam = (key: string, value: string) => setParams(prev => { const next = new URLSearchParams(prev); if (value) next.set(key, value); else next.delete(key); return next; });
  const query = useQuery({
    queryKey: ['admin-engagement', user?.id], enabled: !isLoading && isAdmin,
    queryFn: async () => {
      const [comments, likes, lessons, profiles] = await Promise.all([
        allRows<Tables<'comments'>>((a,b) => supabase.from('comments').select('*').order('id').range(a,b)),
        allRows<Tables<'likes'>>((a,b) => supabase.from('likes').select('id, lesson_id, user_id, created_at, guest_id').order('id').range(a,b)),
        allRows<Pick<Tables<'lessons'>, 'id' | 'title' | 'likes_count'>>((a,b) => supabase.from('lessons').select('id, title, likes_count').order('id').range(a,b)),
        allRows<Pick<Tables<'profiles'>, 'user_id' | 'display_name'>>((a,b) => supabase.from('profiles').select('user_id, display_name').order('id').range(a,b)),
      ]);
      return { comments: comments.sort((a,b) => b.created_at.localeCompare(a.created_at)), likes: likes.sort((a,b) => b.created_at.localeCompare(a.created_at)), lessons, profiles };
    },
  });
  const reportError = () => toast({title:'שגיאה', description:'השמירה לא הצליחה. נסו שוב.', variant:'destructive'});
  const refresh = () => { void client.invalidateQueries({queryKey:['admin-engagement']}); };
  const reply = useMutation({
    mutationFn: async () => {
      const parent = query.data?.comments.find(c => c.id === replyTo);
      if (!parent || !user || !isAdmin) throw new Error('Forbidden');
      const parsed = commentSchema.parse({content, lesson_id: parent.lesson_id});
      const {error} = await supabase.from('comments').insert({content:parsed.content, lesson_id:parent.lesson_id, user_id:user.id, parent_id:parent.id});
      if (error) throw error;
    },
    onSuccess: () => { setReplyTo(null); setContent(''); refresh(); toast({title:'התשובה פורסמה'}); }, onError:reportError,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const {data, error} = await supabase.from('comments').delete().eq('id',id).select('id');
      if (error || !data?.length) throw error || new Error('Not deleted');
    }, onSuccess: () => {setDeleteId(null); refresh();}, onError:reportError,
  });
  if (isLoading) return <p className="p-8 text-center" dir="rtl">טוען...</p>;
  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  const data = query.data;
  const threads = commentThreads(data?.comments || []);
  const title = (id: string) => data?.lessons.find(l => l.id === id)?.title || 'שיעור';
  const author = (c: {user_id: string | null; guest_name?: string | null}) => c.user_id ? data?.profiles.find(p => p.user_id === c.user_id)?.display_name || 'משתמש' : c.guest_name || 'אורח';
  const filtered = threads.filter(({comment:c,replies}) => (lessonFilter === 'all' || c.lesson_id === lessonFilter) && (!unanswered || !replies.length) && (!search || [c.content, author(c), ...replies.map(r=>r.content)].some(t => t.toLowerCase().includes(search.toLowerCase()))));
  return <main dir="rtl" className="min-h-screen bg-background px-4 py-8">
    <Helmet><title>תגובות ואהבתי | ניהול האתר</title><meta name="robots" content="noindex, nofollow" /></Helmet>
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-heading font-bold text-primary">תגובות ואהבתי</h1><Button asChild variant="outline"><Link to="/">חזרה לאתר</Link></Button></div>
      {query.isPending ? <p>טוען תגובות ואהבתי...</p> : query.isError ? <div role="alert">לא ניתן לטעון את הנתונים. <Button onClick={()=>query.refetch()}>נסה שוב</Button></div> : <>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">{[['תגובות',threads.length],['ממתינות לתשובה',threads.filter(t=>!t.replies.length).length],['סימוני אהבתי',data.likes.length]].map(([label,count])=><Card key={label}><CardContent className="p-5"><p className="text-muted-foreground">{label}</p><p className="text-3xl font-bold mt-1">{count}</p></CardContent></Card>)}</div>
        <Tabs value={tab} onValueChange={v=>setParam('tab',v)} dir="rtl">
          <TabsList><TabsTrigger value="comments">תגובות</TabsTrigger><TabsTrigger value="likes">אהבתי</TabsTrigger></TabsList>
          <div className="mt-4 space-y-2"><Select value={lessonFilter} onValueChange={v=>setParam('lesson',v)}><SelectTrigger aria-label="סינון לפי שיעור" className="sm:w-72"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">כל השיעורים</SelectItem>{data.lessons.map(l=><SelectItem key={l.id} value={l.id}>{l.title}</SelectItem>)}</SelectContent></Select><p className="text-xs text-muted-foreground">התאריכים והשעות מוצגים לפי שעון ישראל. בחירת השיעור חלה על שתי הלשוניות.</p></div>
          <TabsContent value="comments" className="space-y-4 mt-5">
            <div className="flex flex-col sm:flex-row gap-3"><Input aria-label="חיפוש תגובות" placeholder="חיפוש לפי טקסט או שם כותב" value={search} onChange={e=>setParam('search',e.target.value)} /></div>
            <label className="flex items-center gap-2"><Checkbox checked={unanswered} onCheckedChange={v=>setParam('unanswered',v===true?'true':'')} />רק תגובות שלא נענו</label>
            {!filtered.length && <p className="text-center text-muted-foreground py-8">אין תגובות להצגה</p>}
            {filtered.map(({comment:c,replies})=><Card key={c.id}><CardContent className="p-5 space-y-4">
              <Link className="font-semibold text-primary underline" to={`/lesson/${c.lesson_id}#comment-${c.id}`}>{title(c.lesson_id)}</Link>
              <div className="flex flex-wrap gap-3 text-sm"><strong>כינוי: {author(c)}</strong><span className="text-muted-foreground">{time(c.created_at)}</span>{!replies.length && <span className="text-primary">ממתינה לתשובה</span>}</div>
              <p className="whitespace-pre-wrap break-words">{c.content}</p>
              {replies.slice().reverse().map(r=><div key={r.id} className="border-r-2 border-primary/30 pr-4 bg-muted/40 p-3 rounded"><div className="flex justify-between gap-2"><span className="text-sm font-semibold">{author(r)} · מנהל האתר</span><Button variant="ghost" size="sm" onClick={()=>setDeleteId(r.id)}>מחק תשובה</Button></div><p className="text-xs text-muted-foreground">{time(r.created_at)}</p><p className="whitespace-pre-wrap break-words mt-2">{r.content}</p></div>)}
              <div className="flex gap-2"><Button onClick={()=>{setReplyTo(c.id);setContent('');}}>השב</Button><Button variant="outline" onClick={()=>setDeleteId(c.id)}>מחק</Button></div>
              {replyTo === c.id && <form className="space-y-3" onSubmit={e=>{e.preventDefault(); if(!reply.isPending) reply.mutate();}}><Textarea autoFocus aria-label="התשובה שלך" value={content} onChange={e=>setContent(e.target.value)} maxLength={1000} placeholder="כתבו תשובה לתגובה..." /><p className="text-xs text-muted-foreground">{content.length} / 1000 · התשובה תפורסם לכל הקוראים</p><div className="flex gap-2"><Button disabled={!content.trim() || reply.isPending} type="submit">{reply.isPending?'מפרסם...':'פרסם תשובה'}</Button><Button type="button" variant="ghost" disabled={reply.isPending} onClick={()=>setReplyTo(null)}>ביטול</Button></div></form>}
            </CardContent></Card>)}
          </TabsContent>
          <TabsContent value="likes" className="space-y-6 mt-5"><Card><CardContent className="p-5"><h2 className="font-semibold text-xl mb-4">אהבתי לפי שיעור</h2>{data.lessons.filter(l => lessonFilter === 'all' || l.id === lessonFilter).sort((a,b)=>b.likes_count-a.likes_count).map(l=><div key={l.id} className="flex justify-between gap-4 border-b py-3"><Link className="text-primary underline" to={`/lesson/${l.id}`}>{l.title}</Link><span className="shrink-0">{l.likes_count} אהבתי</span></div>)}</CardContent></Card><Card><CardContent className="p-5"><h2 className="font-semibold text-xl mb-2">סימוני אהבתי אחרונים</h2><p className="text-sm text-muted-foreground mb-4">סימוני אורחים אינם כוללים שם או פרטים מזהים.</p>{!data.likes.filter(l => lessonFilter === 'all' || l.lesson_id === lessonFilter).length && <p>אין סימוני אהבתי</p>}{data.likes.filter(l => lessonFilter === 'all' || l.lesson_id === lessonFilter).map(l=><div key={l.id} className="border-b py-3"><Link className="text-primary underline" to={`/lesson/${l.lesson_id}`}>{title(l.lesson_id)}</Link><p className="text-sm mt-1">{author(l)} · {time(l.created_at)}</p></div>)}</CardContent></Card></TabsContent>
        </Tabs>
      </>}
    </div>
    <AlertDialog open={!!deleteId} onOpenChange={open=>{if(!open && !remove.isPending) setDeleteId(null);}}><AlertDialogContent dir="rtl"><AlertDialogHeader><AlertDialogTitle>למחוק את התגובה?</AlertDialogTitle><AlertDialogDescription>התגובה וכל התשובות שמתחתיה יימחקו. אי אפשר לבטל פעולה זו.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={remove.isPending}>ביטול</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={e=>{e.preventDefault();if(deleteId) remove.mutate(deleteId);}}>{remove.isPending?'מוחק...':'מחק לצמיתות'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </main>;
}
