import { Suspense, lazy, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Loader2, Wrench } from "lucide-react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";
import { ThemeInitModal } from "@/components/ThemeInitModal";
import ErrorBoundary from "./components/ErrorBoundary";
import BackButton from "./components/BackButton";
import ActiveTokenBanner from "./components/ActiveTokenBanner";
import InstallAppPrompt from "./components/InstallAppPrompt";
import StageDemoSwitcher from "./components/pitch/StageDemoSwitcher";
import Index from "./pages/Index.tsx";
import SignIn from "./pages/SignIn.tsx";
const CustomerJoinEntry = lazy(() => import("./pages/CustomerJoinEntry.tsx"));
import AdminRoute from "./components/admin/AdminRoute.tsx";
import NotFound from "./pages/NotFound.tsx";

const lazyRetry = <T extends ComponentType<any>>(importer: () => Promise<{ default: T }>) =>
  lazy(async () => {
    try {
      return await importer();
    } catch (err) {
      const key = "qblink.chunkReload";
      const reloaded = sessionStorage.getItem(key);
      if (!reloaded) {
        sessionStorage.setItem(key, "1");
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      sessionStorage.removeItem(key);
      throw err;
    }
  });

const JoinQueue = lazyRetry(() => import("./pages/JoinQueue.tsx"));
const Onboarding = lazyRetry(() => import("./pages/Onboarding.tsx"));
const RoleSelection = lazyRetry(() => import("./pages/RoleSelection.tsx"));
const ForgotPassword = lazyRetry(() => import("./pages/ForgotPassword.tsx"));
const CustomerSignUp = lazy(() => import("./pages/CustomerSignUp.tsx"));
const BusinessSignUp = lazy(() => import("./pages/BusinessSignUp.tsx"));
const CustomerDashboard = lazy(() => import("./pages/CustomerDashboard.tsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.tsx"));
const Analytics = lazy(() => import("./pages/Analytics.tsx"));
const Insights = lazy(() => import("./pages/Insights.tsx"));
const QueueHealth = lazy(() => import("./pages/QueueHealth.tsx"));
const Tokens = lazy(() => import("./pages/Tokens.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const QueueHistory = lazy(() => import("./pages/QueueHistory.tsx"));
const PublicDisplay = lazy(() => import("./pages/PublicDisplay.tsx"));
const AffiliatePage = lazy(() => import("./pages/AffiliatePage.tsx"));
const Install = lazy(() => import("./pages/Install.tsx"));
const Pickup = lazy(() => import("./pages/Pickup.tsx"));
const PickupOrder = lazy(() => import("./pages/PickupOrder.tsx"));
const PickupTrack = lazy(() => import("./pages/PickupTrack.tsx"));
const MenuManagement = lazy(() => import("./pages/MenuManagement.tsx"));
const AdminOverview = lazy(() => import("./pages/admin/AdminOverview.tsx"));
const AdminBusinesses = lazy(() => import("./pages/admin/AdminBusinesses.tsx"));
const AdminCustomers = lazy(() => import("./pages/admin/AdminCustomers.tsx"));
const AdminQueues = lazy(() => import("./pages/admin/AdminQueues.tsx"));
const AdminAnalytics = lazy(() => import("./pages/admin/AdminAnalytics.tsx"));
const AdminDailyAnalytics = lazy(() => import("./pages/admin/AdminDailyAnalytics.tsx"));
const AdminRevenue = lazy(() => import("./pages/admin/AdminRevenue.tsx"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings.tsx"));
const AdminLeads = lazy(() => import("./pages/admin/AdminLeads.tsx"));
const AdminDiscovery = lazy(() => import("./pages/admin/AdminDiscovery.tsx"));
const AdminContent = lazy(() => import("./pages/admin/AdminContent.tsx"));
const AdminAnnouncements = lazy(() => import("./pages/admin/AdminAnnouncements.tsx"));
const AdminMarketing = lazy(() => import("./pages/admin/AdminMarketing.tsx"));
const AdminQueueTemplates = lazy(() => import("./pages/admin/AdminQueueTemplates.tsx"));
const AdminSupport = lazy(() => import("./pages/admin/AdminSupport.tsx"));
const AdminImpact = lazy(() => import("./pages/admin/AdminImpact.tsx"));
const AdminAIKnowledge = lazy(() => import("./pages/admin/AdminAIKnowledge.tsx"));
const AdminNotifications = lazy(() => import("./pages/admin/AdminNotifications.tsx"));
const AdminSystem = lazy(() => import("./pages/admin/AdminSystem.tsx"));
const AdminExports = lazy(() => import("./pages/admin/AdminExports.tsx"));
const PwaStatus = lazy(() => import("./pages/PwaStatus.tsx"));
const CacheDiagnostics = lazy(() => import("./pages/CacheDiagnostics.tsx"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent.tsx"));
const PitchDemo = lazy(() => import("./pages/PitchDemo.tsx"));
const RoiCalculatorPage = lazy(() => import("./pages/RoiCalculatorPage.tsx"));
const ChaosToClarityPage = lazy(() => import("./pages/ChaosToClarityPage.tsx"));
const IndustryMorphPage = lazy(() => import("./pages/IndustryMorphPage.tsx"));
const LegalPage = lazy(() => import("./pages/LegalPage.tsx"));
const AboutUs = lazy(() => import("./pages/AboutUs.tsx"));
const Compare = lazy(() => import("./pages/Compare.tsx"));

const queryClient = new QueryClient();

/** Visible, layout-stable fallback while a route chunk loads. */
const RouteFallback = () => (
  <div className="min-h-dvh bg-background flex items-center justify-center" role="status" aria-live="polite" aria-label="Loading page">
    <Loader2 className="w-6 h-6 animate-spin text-primary" />
  </div>
);

/**
 * Renders a small floating back button on every page except the
 * landing page and the public kiosk display.
 */
const GlobalBackButton = () => {
  const { pathname } = useLocation();
  const hidden =
    pathname === "/" ||
    pathname === "/pitch" ||
    pathname === "/roi" ||
    pathname === "/calculator" ||
    pathname === "/chaos-to-clarity" ||
    pathname === "/industries" ||
    pathname.startsWith("/display/") ||
    pathname.startsWith("/customer-dashboard") ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/pickup") ||
    pathname.startsWith("/join") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/auth/signin") ||
    pathname.startsWith("/auth/forgot-password") ||
    pathname.startsWith("/auth/customer") ||
    pathname.startsWith("/auth/business") ||
    pathname.startsWith("/install");
  if (hidden) return null;
  return <BackButton />;
};

const ROUTE_TITLES: Array<[RegExp, string]> = [
  [/^\/dashboard\/analytics\/?$/, "Analytics — Qblink"],
  [/^\/dashboard\/insights\/?$/, "Insights — Qblink"],
  [/^\/dashboard\/queue-health\/?$/, "Queue Health — Qblink"],
  [/^\/dashboard\/tokens\/?$/, "Tokens — Qblink"],
  [/^\/dashboard\/settings\/?$/, "Settings — Qblink"],
  [/^\/dashboard\/history\/?$/, "Queue History — Qblink"],
  [/^\/dashboard\/pickup\/?$/, "Pickup Orders — Qblink"],
  [/^\/dashboard\/menu\/?$/, "Menu — Qblink"],
  [/^\/dashboard\/?$/, "Queue Manager — Qblink"],
  [/^\/customer-dashboard\/?$/, "Discover Queues — Qblink"],
  [/^\/admin\/businesses\/?$/, "Admin Businesses — Qblink"],
  [/^\/admin\/customers\/?$/, "Admin Customers — Qblink"],
  [/^\/admin\/queues\/?$/, "Admin Queues — Qblink"],
  [/^\/admin\/analytics\/?$/, "Admin Analytics — Qblink"],
  [/^\/admin\/revenue\/?$/, "Admin Revenue — Qblink"],
  [/^\/admin\/leads\/?$/, "Admin Leads — Qblink"],
  [/^\/admin\/discovery\/?$/, "Admin Discovery — Qblink"],
  [/^\/admin\/settings\/?$/, "Admin Settings — Qblink"],
  [/^\/admin\/content\/?$/, "Admin Content — Qblink"],
  [/^\/admin\/announcements\/?$/, "Admin Announcements — Qblink"],
  [/^\/admin\/marketing\/?$/, "Admin Marketing — Qblink"],
  [/^\/admin\/queue-templates\/?$/, "Admin Templates — Qblink"],
  [/^\/admin\/support\/?$/, "Admin Support — Qblink"],
  [/^\/admin\/impact\/?$/, "Admin Impact — Qblink"],
  [/^\/admin\/ai\/?$/, "Admin AI — Qblink"],
  [/^\/admin\/notifications\/?$/, "Admin Notifications — Qblink"],
  [/^\/admin\/system\/?$/, "Admin System — Qblink"],
  [/^\/admin\/exports\/?$/, "Admin Exports — Qblink"],
  [/^\/admin\/?$/, "Admin Overview — Qblink"],
  [/^\/join\//, "Live Queue — Qblink"],
  [/^\/display\//, "Public Display — Qblink"],
  [/^\/pickup\/track\//, "Track Pickup Order — Qblink"],
  [/^\/pickup\//, "Order Pickup — Qblink"],
  [/^\/auth\/signin\/?$/, "Sign In — Qblink"],
  [/^\/auth\/forgot-password\/?$/, "Reset Password — Qblink"],
  [/^\/auth\/customer\/?$/, "Customer Sign Up — Qblink"],
  [/^\/auth\/business\/?$/, "Business Sign Up — Qblink"],
  [/^\/auth\/?$/, "Choose Account Type — Qblink"],
  [/^\/privacy\/?$/, "Privacy Policy — Qblink"],
  [/^\/terms\/?$/, "Terms of Service — Qblink"],
  [/^\/install\/?$/, "Install Qblink — Qblink"],
  [/^\/pwa-status\/?$/, "App Status — Qblink"],
  [/^\/cache-diagnostics\/?$/, "Cache Diagnostics — Qblink"],
  [/^\/$/, "Qblink — Customer Flow Intelligence Platform"],
];

/** Keeps the browser tab title accurate across client-side route transitions. */
const RouteTitleSync = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const match = ROUTE_TITLES.find(([re]) => re.test(pathname));
    document.title = match ? match[1] : "Qblink — Customer Flow Intelligence Platform";
  }, [pathname]);
  return null;
};

const MaintenanceGate = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const [maintenance, setMaintenance] = useState(false);

  useEffect(() => {
    let active = true;
    supabase
      .from("system_settings")
      .select("value")
      .eq("key", "platform_defaults")
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data?.value || typeof data.value !== "object") return;
        setMaintenance(Boolean((data.value as Record<string, unknown>).maintenance));
      });
    return () => { active = false; };
  }, [pathname]);

  if (maintenance && !pathname.startsWith("/admin") && !pathname.startsWith("/auth")) {
    return (
      <div className="min-h-dvh bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-card border border-border rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Wrench className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold">Qblink is under maintenance</h1>
          <p className="text-sm text-muted-foreground">
            We are performing scheduled maintenance to keep queues fast and reliable. Please check back shortly.
          </p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <ErrorBoundary>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <MaintenanceGate>
            <RouteTitleSync />
            <GlobalBackButton />
            <ActiveTokenBanner />
            <StageDemoSwitcher />
            <InstallAppPrompt />
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/pitch" element={<PitchDemo />} />
            <Route path="/roi" element={<RoiCalculatorPage />} />
            <Route path="/calculator" element={<RoiCalculatorPage />} />
            <Route path="/chaos-to-clarity" element={<ChaosToClarityPage />} />
            <Route path="/industries" element={<IndustryMorphPage />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/auth" element={<RoleSelection />} />
            <Route path="/auth/signin" element={<SignIn />} />
            <Route path="/auth/forgot-password" element={<ForgotPassword />} />
            <Route path="/auth/customer" element={<CustomerSignUp />} />
            <Route path="/auth/business" element={<BusinessSignUp />} />
            <Route path="/customer-dashboard" element={<CustomerDashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/dashboard/analytics" element={<Analytics />} />
            <Route path="/dashboard/insights" element={<Insights />} />
            <Route path="/dashboard/queue-health" element={<QueueHealth />} />
            <Route path="/dashboard/tokens" element={<Tokens />} />
            <Route path="/dashboard/settings" element={<Settings />} />
            <Route path="/dashboard/history" element={<QueueHistory />} />
            <Route path="/dashboard/pickup" element={<Pickup />} />
            <Route path="/dashboard/menu" element={<MenuManagement />} />
            <Route path="/join" element={<CustomerJoinEntry />} />
            <Route path="/join/:queueId" element={<JoinQueue />} />
            <Route path="/display/:queueId" element={<PublicDisplay />} />
            <Route path="/pickup/:businessId" element={<PickupOrder />} />
            <Route path="/pickup/track/:orderId" element={<PickupTrack />} />
            <Route path="/affiliate" element={<AffiliatePage />} />
            <Route path="/about" element={<AboutUs />} />
            <Route path="/devansh-doshi" element={<Navigate to="/about" replace />} />
          <Route path="/compare" element={<Compare />} />
            <Route path="/privacy" element={<LegalPage type="privacy" />} />
            <Route path="/terms" element={<LegalPage type="terms" />} />
            <Route path="/install" element={<Install />} />
            <Route path="/pwa-status" element={<PwaStatus />} />
            <Route path="/cache-diagnostics" element={<CacheDiagnostics />} />
            <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
            <Route path="/admin" element={<AdminRoute><AdminOverview /></AdminRoute>} />
            <Route path="/admin/businesses" element={<AdminRoute><AdminBusinesses /></AdminRoute>} />
            <Route path="/admin/customers" element={<AdminRoute><AdminCustomers /></AdminRoute>} />
            <Route path="/admin/queues" element={<AdminRoute><AdminQueues /></AdminRoute>} />
            <Route path="/admin/analytics" element={<AdminRoute><AdminAnalytics /></AdminRoute>} />
            <Route path="/admin/daily-analytics" element={<AdminRoute><AdminDailyAnalytics /></AdminRoute>} />
            <Route path="/admin/revenue" element={<AdminRoute><AdminRevenue /></AdminRoute>} />
            <Route path="/admin/leads" element={<AdminRoute><AdminLeads /></AdminRoute>} />
            <Route path="/admin/discovery" element={<AdminRoute><AdminDiscovery /></AdminRoute>} />
            <Route path="/admin/settings" element={<AdminRoute><AdminSettings /></AdminRoute>} />
            <Route path="/admin/content" element={<AdminRoute><AdminContent /></AdminRoute>} />
            <Route path="/admin/announcements" element={<AdminRoute><AdminAnnouncements /></AdminRoute>} />
            <Route path="/admin/marketing" element={<AdminRoute><AdminMarketing /></AdminRoute>} />
            <Route path="/admin/queue-templates" element={<AdminRoute><AdminQueueTemplates /></AdminRoute>} />
            <Route path="/admin/support" element={<AdminRoute><AdminSupport /></AdminRoute>} />
            <Route path="/admin/impact" element={<AdminRoute><AdminImpact /></AdminRoute>} />
            <Route path="/admin/ai" element={<AdminRoute><AdminAIKnowledge /></AdminRoute>} />
            <Route path="/admin/notifications" element={<AdminRoute><AdminNotifications /></AdminRoute>} />
            <Route path="/admin/system" element={<AdminRoute><AdminSystem /></AdminRoute>} />
            <Route path="/admin/exports" element={<AdminRoute><AdminExports /></AdminRoute>} />
            <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
            </MaintenanceGate>
          </BrowserRouter>
          </ErrorBoundary>
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
