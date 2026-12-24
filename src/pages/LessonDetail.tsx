import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, Heart, MessageCircle, Calendar, Clock, Share2, Eye, Printer, Download } from "lucide-react";
import { trackLessonView, formatViewCount } from "@/lib/viewTracker";
import { trackAudio, downloadAudio } from "@/lib/audioTracker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/ui/use-toast";
import { useCanonical } from "@/hooks/useCanonical";
import DOMPurify from 'dompurify';
import { LessonComments } from "@/components/LessonComments";
import { useMutation, useQuery } from "@tanstack/react-query";
import { selectRelatedLessons } from "@/lib/relatedLessons.mjs";
import { getGuestLike, setGuestLike } from "@/lib/guestEngagement";

const SITE_BASE = "https://maamin-beemet.co.il";
const SITE_NAME = "לימודי מקרא ויהדות";

function truncate(text: string, max = 155) {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + "…";
}

interface Lesson {
  id: string;
  title: string;
  summary: string;
  content: string;
  image_url: string | null;
  created_at: string;
  updated_at?: string | null;
  related_lessons?: string[];
  topic_id?: string | null;
  topic: {
    name: string;
  };
  likes_count: number;
  comments_count: number;
  views_count: number;
  isLiked?: boolean;
}

interface RelatedLesson {
  id: string;
  title: string;
  summary: string;
}

export default function LessonDetail() {
  const { id } = useParams<{ id: string }>();
  useCanonical(id ? `/lesson/${id}` : undefined);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [relatedLessons, setRelatedLessons] = useState<RelatedLesson[]>([]);
  const { data: recommendationCandidates = [] } = useQuery({
    queryKey: ['published-lesson-recommendations'],
    queryFn: async () => {
      const { data, error } = await supabase.from('lessons')
        .select('id, title, summary, topic_id, related_lessons, published, created_at')
        .eq('published', true).order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    staleTime: 60_000,
  });
  const moreLessons = lesson?.id === id ? selectRelatedLessons(lesson, recommendationCandidates) : [];
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const viewTrackedRef = useRef(false);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (id) {
      fetchLesson();
    }
  }, [id, user]);

  useEffect(() => {
    if (id && lesson && !viewTrackedRef.current) {
      viewTrackedRef.current = true;
      trackLessonView(id).then((counted) => {
        if (counted) {
          setLesson(prev => prev ? { ...prev, views_count: prev.views_count + 1 } : null);
        }
      });
    }
  }, [id, lesson]);

  const likeMutation = useMutation({
    mutationFn: async (shouldLike: boolean) => {
      if (!lesson) throw new Error("השיעור לא נטען");

      if (!user) {
        const result = await setGuestLike(lesson.id, shouldLike);
        return {
          isLiked: result.isLiked,
          likesCount: result.likesCount ?? Math.max(0, lesson.likes_count + (shouldLike ? 1 : -1)),
        };
      }

      if (shouldLike) {
        const { error } = await supabase.from("likes").insert({
          lesson_id: lesson.id,
          user_id: user.id,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("likes")
          .delete()
          .eq("lesson_id", lesson.id)
          .eq("user_id", user.id);
        if (error) throw error;
      }

      return {
        isLiked: shouldLike,
        likesCount: Math.max(0, lesson.likes_count + (shouldLike ? 1 : -1)),
      };
    },
    onSuccess: (result) => {
      setLesson((prev) =>
        prev ? { ...prev, isLiked: result.isLiked, likes_count: result.likesCount } : prev
      );
    },
    onError: () => {
      toast({
        title: "שגיאה",
        description: "לא ניתן לעדכן את סימון האהבתי. נסו שוב.",
        variant: "destructive",
      });
    },
  });

  const fetchLesson = async () => {
    setIsLoading(true);
    setRelatedLessons([]);
    try {
      const { data: lessonData, error } = await supabase
        .from("lessons")
        .select(`
          *,
          topic:topics(name)
        `)
        .eq("id", id)
        .eq("published", true)
        .single();

      if (error) {
        console.error("Error fetching lesson:", error);
        return;
      }

      let isLiked = false;
      if (user) {
        const { data: likeData } = await supabase
          .from("likes")
          .select("id")
          .eq("lesson_id", id)
          .eq("user_id", user.id)
          .maybeSingle();

        isLiked = !!likeData;
      } else {
        try {
          isLiked = await getGuestLike(lessonData.id);
        } catch (error) {
          console.error("Error fetching guest like:", error);
        }
      }

      setLesson({
        ...lessonData,
        isLiked
      });

      if (lessonData.related_lessons && lessonData.related_lessons.length > 0) {
        const { data: relatedData } = await supabase
          .from("lessons")
          .select("id, title, summary")
          .in("id", lessonData.related_lessons)
          .eq("published", true);
        
        if (relatedData) {
          setRelatedLessons(relatedData);
        }
      }
    } catch (err) {
      console.error("Error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLike = () => {
    if (!lesson || likeMutation.isPending) return;
    likeMutation.mutate(!lesson.isLiked);
  };

  const handleCommentClick = () => {
    document.getElementById("lesson-comments")?.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("lesson-comment-content")?.focus({ preventScroll: true });
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: lesson?.title,
        text: lesson?.summary,
        url: window.location.href,
      });
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast({
        title: "הקישור הועתק",
        description: "הקישור הועתק ללוח",
      });
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('he-IL');
  };

  const handleDownloadPdf = async () => {
    if (!lesson || !contentRef.current) return;
    
    setIsGeneratingPdf(true);
    
    try {
      // Dynamic imports to avoid build-time type resolution issues
      const [{ jsPDF }, html2canvasModule] = await Promise.all([
        import('jspdf'),
        import('html2canvas')
      ]);
      const html2canvas = html2canvasModule.default;
      
      // A4 dimensions at 96 DPI: 794px x 1123px, use slightly smaller for margins
      const a4WidthPx = 750;
      
      const pdfContent = document.createElement('div');
      pdfContent.style.direction = 'rtl';
      pdfContent.style.fontFamily = 'Arial, sans-serif';
      pdfContent.style.padding = '40px';
      pdfContent.style.backgroundColor = 'white';
      pdfContent.style.color = 'black';
      pdfContent.style.width = `${a4WidthPx}px`;
      pdfContent.style.position = 'absolute';
      pdfContent.style.left = '-9999px';
      
      const sanitizedTitle = DOMPurify.sanitize(lesson.title);
      const sanitizedTopic = DOMPurify.sanitize(lesson.topic.name);
      const sanitizedSummary = DOMPurify.sanitize(lesson.summary);
      const sanitizedContent = DOMPurify.sanitize(lesson.content);
      
      pdfContent.innerHTML = `
        <div style="border-bottom: 4px solid #1a365d; padding-bottom: 20px; margin-bottom: 24px;">
          <h1 style="font-size: 32px; margin-bottom: 12px; text-align: right; font-weight: bold; color: #1a365d;">${sanitizedTitle}</h1>
          <p style="color: #64748b; font-size: 13px; text-align: right; margin: 0;">${formatDate(lesson.created_at)}</p>
        </div>
        
        <div style="background: linear-gradient(135deg, #f0f9ff, #e0f2fe); border-right: 4px solid #0ea5e9; padding: 20px; margin-bottom: 28px; border-radius: 8px;">
          <p style="font-size: 17px; color: #0c4a6e; text-align: right; line-height: 1.7; margin: 0; font-style: italic;">${sanitizedSummary}</p>
        </div>
        
        <div style="text-align: right; line-height: 2; font-size: 16px; color: #1e293b;">${sanitizedContent}</div>
        
        <div style="border-top: 2px solid #e2e8f0; margin-top: 40px; padding-top: 16px; text-align: center;">
          <p style="color: #94a3b8; font-size: 12px; margin: 0;">מאמין באמת • maamin-beemet.lovable.app</p>
        </div>
      `;
      
      document.body.appendChild(pdfContent);
      
      const canvas = await html2canvas(pdfContent, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });
      
      document.body.removeChild(pdfContent);
      
      const imgData = canvas.toDataURL('image/jpeg', 0.98);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const usableWidth = pdfWidth - (margin * 2);
      
      // Scale to fill the full usable width
      const imgWidth = canvas.width;
      const imgHeight = canvas.height;
      const ratio = usableWidth / imgWidth;
      const scaledWidth = usableWidth;
      const scaledHeight = imgHeight * ratio;
      
      const pageHeight = pdfHeight - (margin * 2);
      let heightLeft = scaledHeight;
      let position = margin;
      
      pdf.addImage(imgData, 'JPEG', margin, position, scaledWidth, scaledHeight);
      heightLeft -= pageHeight;
      
      while (heightLeft > 0) {
        position = heightLeft - scaledHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', margin, position, scaledWidth, scaledHeight);
        heightLeft -= pageHeight;
      }
      
      pdf.save(`${lesson.title}.pdf`);
      
      toast({
        title: "הורדה הושלמה",
        description: "קובץ ה-PDF נשמר בהצלחה",
      });
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast({
        title: "שגיאה",
        description: "לא ניתן ליצור את קובץ ה-PDF",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">השיעור לא נמצא</h1>
          <Button onClick={() => navigate("/")}>
            <ArrowRight className="ml-2 h-4 w-4" />
            חזור לעמוד הראשי
          </Button>
        </div>
      </div>
    );
  }

  const pageTitle = `${lesson.title} | ${SITE_NAME}`.slice(0, 60);
  const pageDescription = truncate(lesson.summary, 155);
  const lessonUrl = `${SITE_BASE}/lesson/${lesson.id}`;
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: lesson.title,
    description: pageDescription,
    datePublished: lesson.created_at,
    ...(lesson.updated_at ? { dateModified: lesson.updated_at } : {}),
    inLanguage: "he",
    mainEntityOfPage: lessonUrl,
    ...(lesson.image_url ? { image: lesson.image_url } : {}),
    publisher: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      url: SITE_BASE,
    },
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-background/50">
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDescription} />
        <meta property="og:type" content="article" />
        <meta property="og:title" content={lesson.title} />
        <meta property="og:description" content={pageDescription} />
        <meta property="og:url" content={lessonUrl} />
        {lesson.image_url && <meta property="og:image" content={lesson.image_url} />}
        <meta name="twitter:title" content={lesson.title} />
        <meta name="twitter:description" content={pageDescription} />
        {lesson.image_url && <meta name="twitter:image" content={lesson.image_url} />}
        <script type="application/ld+json">{JSON.stringify(articleSchema)}</script>
      </Helmet>
      <main className="container mx-auto px-4 py-8">
        <Button 
          variant="ghost" 
          onClick={() => navigate("/")}
          className="mb-6"
        >
          <ArrowRight className="ml-2 h-4 w-4" />
          חזור לעמוד הראשי
        </Button>

        <article className="max-w-4xl mx-auto">
          {lesson.image_url && (
            <div className="relative mb-8 rounded-lg overflow-hidden bg-muted">
              <img 
                src={lesson.image_url} 
                alt={lesson.title}
                className="w-full h-64 md:h-96 object-contain"
              />
            </div>
          )}

          <header className="mb-8 text-right">
            <h1 className="text-4xl md:text-5xl font-heading font-bold mb-4 text-foreground leading-tight">
              {lesson.title}
            </h1>

            {relatedLessons.length > 0 && (
              <div className="mb-6">
                <h2 className="text-sm font-semibold text-muted-foreground mb-3">שיעורים קשורים:</h2>
                <div className="flex flex-wrap gap-2">
                  {relatedLessons.map((relatedLesson) => (
                    <Button asChild
                      key={relatedLesson.id}
                      variant="outline"
                      size="sm"
                      className="text-sm max-w-full h-auto whitespace-normal text-right py-2"
                    >
                      <Link to={`/lesson/${relatedLesson.id}`}>{relatedLesson.title}</Link>
                    </Button>
                  ))}
                </div>
              </div>
            )}
            
            <div className="flex items-center justify-end gap-6 text-muted-foreground mb-4">
              <div className="flex items-center gap-1">
                <span>{formatViewCount(lesson.views_count)}</span>
                <Eye className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-1">
                <span>10 דק'</span>
                <Clock className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-1">
                <span>{formatDate(lesson.created_at)}</span>
                <Calendar className="h-4 w-4" />
              </div>
              {lesson.updated_at && lesson.updated_at.slice(0, 10) !== lesson.created_at.slice(0, 10) && (
                <div className="flex items-center gap-1">
                  <span>עודכן: {formatDate(lesson.updated_at)}</span>
                </div>
              )}
            </div>

            <p className="text-lg text-muted-foreground leading-relaxed mb-6 font-body">
              {lesson.summary}
            </p>

            <div className="flex items-center justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-4">
                <Button 
                  variant="ghost" 
                  size="sm"
                  onClick={handleLike}
                  disabled={likeMutation.isPending}
                  aria-pressed={lesson.isLiked}
                  className={`gap-1 ${lesson.isLiked ? 'text-red-500' : 'text-muted-foreground'}`}
                >
                  <span>{lesson.likes_count}</span>
                  <Heart className={`h-5 w-5 ${lesson.isLiked ? 'fill-current' : ''}`} />
                </Button>
                
                <div className="flex items-center gap-1 text-muted-foreground">
                  <span>{lesson.comments_count}</span>
                  <MessageCircle className="h-5 w-5" />
                </div>

                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={handleShare}
                  className="gap-1"
                >
                  <Share2 className="h-4 w-4" />
                  שתף
                </Button>

                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => window.print()}
                  className="gap-1"
                >
                  <Printer className="h-4 w-4" />
                  הדפס
                </Button>

                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={handleDownloadPdf}
                  disabled={isGeneratingPdf}
                  className="gap-1"
                >
                  <Download className="h-4 w-4" />
                  {isGeneratingPdf ? 'מייצר...' : 'הורד PDF'}
                </Button>
              </div>
            </div>
          </header>

          {(lesson as any).audio_url && (
            <Card className="mb-6">
              <CardContent className="p-5 text-right">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold">האזן לשיעור</h2>
                  <Button variant="outline" size="sm" className="gap-1" onClick={() => downloadAudio(lesson.id, (lesson as any).audio_url, lesson.title)}>
                    <Download className="h-4 w-4" />
                    הורד הקלטה
                  </Button>
                </div>
                <audio controls preload="none" src={(lesson as any).audio_url} className="w-full" onPlay={() => trackAudio(lesson.id, "play")} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="prose prose-lg max-w-none p-8 text-right">
              <div 
                ref={contentRef}
                className="leading-relaxed text-foreground hebrew-content content-typography"
                style={{ direction: 'rtl' }}
                dangerouslySetInnerHTML={{ 
                  __html: DOMPurify.sanitize(lesson.content, {
                    ALLOWED_TAGS: ['p', 'br', 'b', 'i', 'u', 'strong', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'code', 'pre', 'span', 'div'],
                    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'style', 'target', 'rel'],
                    ADD_ATTR: ['target', 'rel'],
                    ALLOW_UNKNOWN_PROTOCOLS: false
                  })
                }}
              />
            </CardContent>
          </Card>

          <section className="mt-8 print:hidden" aria-labelledby="lesson-engagement-heading" dir="rtl">
            <Card>
              <CardContent className="p-6 text-center">
                <h2 id="lesson-engagement-heading" className="text-xl font-heading font-semibold mb-2">
                  השיעור עורר בכם מחשבה?
                </h2>
                <p className="text-muted-foreground leading-relaxed">
                  אם השיעור היה מועיל לכם, סמנו אהבתי. יש לכם שאלה או מחשבה? נשמח לקרוא בתגובות.
                </p>
                <div className="mt-5 flex flex-col sm:flex-row justify-center gap-3">
                  <Button
                    variant={lesson.isLiked ? "default" : "outline"}
                    onClick={handleLike}
                    disabled={likeMutation.isPending}
                    aria-pressed={lesson.isLiked}
                    className="gap-2"
                  >
                    <Heart className={`h-5 w-5 ${lesson.isLiked ? 'fill-current' : ''}`} />
                    {likeMutation.isPending ? "שומר..." : "אהבתי את השיעור"}
                    <span>({lesson.likes_count})</span>
                  </Button>
                  <Button variant="outline" onClick={handleCommentClick} className="gap-2">
                    <MessageCircle className="h-5 w-5" />
                    כתיבת תגובה
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>

          <LessonComments
            lessonId={lesson.id}
            discussionPrompt={(lesson as any).discussion_prompt}
            onCountChange={(delta) =>
              setLesson((prev) =>
                prev ? { ...prev, comments_count: Math.max(0, prev.comments_count + delta) } : prev
              )
            }
          />

          {moreLessons.length > 0 && (
            <section className="mt-12 print:hidden" aria-labelledby="more-lessons-heading" dir="rtl">
              <h2 id="more-lessons-heading" className="text-2xl font-heading font-bold mb-4 text-right">
                שיעורים נוספים שיעניינו אותך
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {moreLessons.map((item) => (
                  <Card key={item.id} className="h-full">
                    <CardContent className="p-5 text-right">
                      <h3 className="text-lg font-semibold mb-2">
                        <Link to={`/lesson/${item.id}`} className="hover:underline">
                          {item.title}
                        </Link>
                      </h3>
                      <p className="text-sm text-muted-foreground line-clamp-3">{item.summary}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}

          <div className="text-center mt-8">
            <Button 
              variant="outline" 
              onClick={() => navigate("/")}
              className="gap-2"
            >
              <ArrowRight className="h-4 w-4" />
              חזור לדף הבית
            </Button>
          </div>
        </article>
      </main>
    </div>
  );
}
