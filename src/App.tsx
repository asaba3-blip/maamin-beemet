import { Helmet } from "react-helmet-async";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import LessonDetail from "./pages/LessonDetail";
import AdminEngagement from "./pages/AdminEngagement";
import AdminAnalytics from "./pages/AdminAnalytics";
import NotFound from "./pages/NotFound";
import Recordings from "./pages/Recordings";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Helmet>
        <title>לימודי מקרא ויהדות - מקור לחכמה ותורה</title>
        <meta name="title" content="לימודי מקרא ויהדות - מקור לחכמה ותורה" />
        <meta name="description" content="אתר לימוד מקרא, אמונה ויהדות עם שיעורים מעמיקים ותובנות רוחניות. שיעורים בפרשיות השבוע, הלכה, חגים ועוד מהמקורות המהימנים ביותר." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://maamin-beemet.co.il/" />
        <meta property="og:title" content="לימודי מקרא ויהדות - מקור לחכמה ותורה" />
        <meta property="og:description" content="אתר לימוד מקרא, אמונה ויהדות עם שיעורים מעמיקים ותובנות רוחניות לקהל הישראלי" />
        <meta property="og:image" content="https://maamin-beemet.co.il/__l5e/assets-v1/b30d2f65-f9ec-4ad0-a748-7ccc53c15541/torah-study-share.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content="https://maamin-beemet.co.il" />
        <meta name="twitter:title" content="לימודי מקרא ויהדות - מקור לחכמה ותורה" />
        <meta name="twitter:description" content="אתר לימוד מקרא, אמונה ויהדות עם שיעורים מעמיקים ותובנות רוחניות לקהל הישראלי" />
        <meta name="twitter:image" content="https://maamin-beemet.co.il/__l5e/assets-v1/b30d2f65-f9ec-4ad0-a748-7ccc53c15541/torah-study-share.jpg" />
        <meta name="twitter:image:alt" content="לימוד תורה ויהדות - חכמת הדורות" />
      </Helmet>
      <Toaster />
      <Sonner />
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/lesson/:id" element={<LessonDetail />} />
        <Route path="/admin/engagement" element={<AdminEngagement />} />
        <Route path="/admin/analytics" element={<AdminAnalytics />} />
        <Route path="/recordings" element={<Recordings />} />
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
