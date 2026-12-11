import { useEffect, useRef, useState, type JSX } from "react";
import { Camera, Menu, X } from "lucide-react";
import type { OrganizerRoute, OrganizerView } from "../../types/organizer";
import { ArchiveView } from "./components/ArchiveView";
import { AssignmentsView } from "./components/AssignmentsView";
import { ContestDetailPage } from "./components/ContestDetailPage";
import { ContestsView } from "./components/ContestsView";
import { CreateContestForm } from "./components/CreateContestForm";
import { JudgesView } from "./components/JudgesView";
import { OverviewView } from "./components/OverviewView";
import { ParticipantsView } from "./components/ParticipantsView";
import { ProfileView } from "./components/ProfileView";
import { ReportsView } from "./components/ReportsView";
import { ResultsView } from "./components/ResultsView";
import { ScoringPublishView } from "./components/ScoringPublishView";
import { Sidebar } from "./components/Sidebar";
import { SubmissionDetailPage } from "./components/SubmissionDetailPage";
import { SubmissionsView } from "./components/SubmissionsView";
import { Topbar } from "./components/Topbar";
import { readOrganizerProfile } from "../../services/profileService";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { PortalMessagesView } from "../../components/PortalMessagesView";
import { resolveOrganizerNotificationView } from "../../services/notificationService";

interface OrganizerPageProps {
  onGoHome?: () => void;
}

const VALID_ORGANIZER_VIEWS: OrganizerView[] = [
  "OVERVIEW",
  "CONTESTS",
  "PARTICIPANTS",
  "SUBMISSIONS",
  "JUDGES",
  "ASSIGNMENTS",
  "ARCHIVE",
  "RESULTS",
  "REPORTS",
  "SCORING_PUBLISH",
  "MESSAGES",
  "PROFILE",
  "CREATE_CONTEST",
  "CONTEST_DETAIL",
  "SUBMISSION_DETAIL",
];

// Trang con (tạo/chi tiết) vẫn sáng mục menu của trang cha.
function getMenuView(route?: OrganizerRoute | null): OrganizerView {
  if (!route || !route.view) return "OVERVIEW";
  if (route.view === "CREATE_CONTEST" || route.view === "CONTEST_DETAIL") return "CONTESTS";
  if (route.view === "SUBMISSION_DETAIL") return route.backTo ?? "SUBMISSIONS";
  return route.view;
}

function renderView(
  route: OrganizerRoute,
  onNavigate: (next: OrganizerRoute) => void,
  onProfileNameSaved: (name: string) => void
): JSX.Element {
  const currentView = route?.view || "OVERVIEW";
  switch (currentView) {
    case "OVERVIEW":
      return <OverviewView onNavigate={onNavigate} />;
    case "CONTESTS":
      return <ContestsView onNavigate={onNavigate} />;
    case "PARTICIPANTS":
      return <ParticipantsView onNavigate={onNavigate} />;
    case "SUBMISSIONS":
      return <SubmissionsView onNavigate={onNavigate} />;
    case "JUDGES":
      return <JudgesView onNavigate={onNavigate} />;
    case "ASSIGNMENTS":
      return <AssignmentsView onNavigate={onNavigate} />;
    case "ARCHIVE":
      return <ArchiveView onNavigate={onNavigate} />;
    case "RESULTS":
      return <ResultsView onNavigate={onNavigate} />;
    case "REPORTS":
      return <ReportsView />;
    case "SCORING_PUBLISH":
      return <ScoringPublishView />;
    case "MESSAGES":
      return (
        <PortalMessagesView
          canNavigateNotification={(item) => resolveOrganizerNotificationView(item) !== null}
          onNavigateNotification={(item) => {
            const target = resolveOrganizerNotificationView(item);
            if (target) {
              onNavigate({ view: target });
              return true;
            }
            return false;
          }}
        />
      );
    case "PROFILE":
      return <ProfileView onNameSaved={onProfileNameSaved} />;
    case "CREATE_CONTEST":
      return (
        <CreateContestForm
          onBack={() => onNavigate({ view: "CONTESTS" })}
          onCreated={(contest) => onNavigate({ view: "CONTEST_DETAIL", id: contest.id })}
        />
      );
    case "CONTEST_DETAIL":
      return <ContestDetailPage contestId={route?.id ?? ""} onBack={() => onNavigate({ view: "CONTESTS" })} />;
    case "SUBMISSION_DETAIL":
      return (
        <SubmissionDetailPage
          submissionId={route?.id ?? ""}
          onBack={() => onNavigate({ view: route?.backTo ?? "SUBMISSIONS" })}
          onViewContest={(contestId) => onNavigate({ view: "CONTEST_DETAIL", id: contestId })}
        />
      );
    default:
      return <OverviewView onNavigate={onNavigate} />;
  }
}

const ORGANIZER_ROUTE_KEY = 'organizer_active_route';

function buildOrganizerHash(route: OrganizerRoute): string {
  if (route.view === "OVERVIEW" && !route.id && !route.backTo) return "#/organizer";
  const params = new URLSearchParams();
  if (route.view !== "OVERVIEW") params.set("view", route.view);
  if (route.id) params.set("id", route.id);
  if (route.backTo) params.set("backTo", route.backTo);
  const qs = params.toString();
  return qs ? `#/organizer?${qs}` : "#/organizer";
}

function parseOrganizerRouteFromHash(): OrganizerRoute | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash;
  if (!raw.toLowerCase().startsWith("#/organizer")) return null;
  const qIdx = raw.indexOf("?");
  if (qIdx === -1) return { view: "OVERVIEW" };
  const params = new URLSearchParams(raw.slice(qIdx + 1));
  const rawView = params.get("view") as OrganizerView | null;
  const view = rawView && VALID_ORGANIZER_VIEWS.includes(rawView) ? rawView : "OVERVIEW";
  const id = params.get("id") || undefined;
  const rawBack = params.get("backTo") as OrganizerView | null;
  const backTo = rawBack && VALID_ORGANIZER_VIEWS.includes(rawBack) ? rawBack : undefined;
  return { view, id, backTo };
}

export default function OrganizerPage({ onGoHome }: OrganizerPageProps) {
  const initialFromHash = parseOrganizerRouteFromHash();
  const [route, setRoute] = useState<OrganizerRoute>(() => {
    if (initialFromHash) return initialFromHash;
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(ORGANIZER_ROUTE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === "object" && VALID_ORGANIZER_VIEWS.includes(parsed.view)) {
            return parsed;
          }
        }
      } catch {}
    }
    return { view: "OVERVIEW" };
  });
  const [organizerName, setOrganizerName] = useState(() => readOrganizerProfile().fullName);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileCloseButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.history.replaceState({ portal: "ORGANIZER", route }, "", buildOrganizerHash(route));

    const handlePopState = (event: PopStateEvent) => {
      if (!window.location.hash.toLowerCase().startsWith("#/organizer")) return;
      const state = event.state as { portal?: string; route?: OrganizerRoute } | null;
      const next = state?.portal === "ORGANIZER" && state.route && VALID_ORGANIZER_VIEWS.includes(state.route.view)
        ? state.route
        : parseOrganizerRouteFromHash() ?? { view: "OVERVIEW" as OrganizerView };
      setRoute(next);
      setIsMobileMenuOpen(false);
      try {
        localStorage.setItem(ORGANIZER_ROUTE_KEY, JSON.stringify(next));
      } catch {}
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigate = (next: OrganizerRoute) => {
    if (next.view !== route.view || next.id !== route.id || next.backTo !== route.backTo) {
      window.history.pushState({ portal: "ORGANIZER", route: next }, "", buildOrganizerHash(next));
    }
    setRoute(next);
    setIsMobileMenuOpen(false);
    try {
      localStorage.setItem(ORGANIZER_ROUTE_KEY, JSON.stringify(next));
    } catch {}
  };

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setIsMobileMenuOpen(false); };
    document.addEventListener("keydown", closeOnEscape);
    mobileCloseButtonRef.current?.focus();
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isMobileMenuOpen]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <div className="sticky top-0 hidden h-screen w-60 shrink-0 md:block">
        <Sidebar activeView={getMenuView(route)} onNavigate={(view) => navigate({ view })} onGoHome={onGoHome} organizerName={organizerName} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-4 md:hidden">
          <button type="button" onClick={() => setIsMobileMenuOpen(true)} aria-label="Mở menu ban tổ chức" aria-expanded={isMobileMenuOpen} className="rounded-lg p-2 text-[#0B356B] hover:bg-blue-50"><Menu size={22} aria-hidden="true" /></button>
          <span className="flex items-center gap-2 font-semibold text-[#0B356B]"><Camera size={22} aria-hidden="true" />FilmContest</span>
          <span className="ml-auto text-xs font-semibold uppercase tracking-wider text-slate-500">Organizer</span>
        </div>
        <Topbar
          activeView={getMenuView(route)}
          organizerName={organizerName}
          onNavigate={(view) => navigate({ view })}
          onGoHome={onGoHome}
          onOpenMenu={() => setIsMobileMenuOpen(true)}
        />
        <main id="organizer-main-content" className="mx-auto w-full max-w-[1700px] p-4 outline-none sm:p-6 lg:p-8">
          <ErrorBoundary portalName="Ban tổ chức" onReset={() => navigate({ view: "OVERVIEW" })}>
            {renderView(route, navigate, setOrganizerName)}
          </ErrorBoundary>
        </main>
      </div>
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu ban tổ chức">
          <button type="button" className="absolute inset-0 bg-slate-950/60" onClick={() => setIsMobileMenuOpen(false)} aria-label="Đóng menu" />
          <div className="absolute inset-y-0 left-0 w-60 shadow-xl"><Sidebar activeView={getMenuView(route)} onNavigate={(view) => navigate({ view })} onGoHome={onGoHome} organizerName={organizerName} /></div>
          <button ref={mobileCloseButtonRef} type="button" onClick={() => setIsMobileMenuOpen(false)} aria-label="Đóng menu ban tổ chức" className="absolute left-[15.5rem] top-4 rounded-full bg-white p-2 text-slate-800 shadow-md"><X size={20} aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}
