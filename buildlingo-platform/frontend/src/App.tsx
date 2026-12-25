import { lazy } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import type { Role } from "./api/types";
import { Layout } from "./components/Layout";
import { PageTitle } from "./components/ui";
import { DictionaryPage } from "./pages/DictionaryPage";
import { useSession } from "./state/session";

const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await load())[name] }));

const StudioPage = named(() => import("./pages/StudioPage"), "StudioPage");
const InterpreterPage = named(() => import("./pages/InterpreterPage"), "InterpreterPage");
const TradePage = named(() => import("./pages/TradePage"), "TradePage");
const FlashcardsPage = named(() => import("./pages/FlashcardsPage"), "FlashcardsPage");
const QuizPage = named(() => import("./pages/QuizPage"), "QuizPage");
const MissedPage = named(() => import("./pages/MissedPage"), "MissedPage");
const ApprenticePage = named(() => import("./pages/ApprenticePage"), "ApprenticePage");
const LanguagesPage = named(() => import("./pages/InfoPages"), "LanguagesPage");
const HelpPage = named(() => import("./pages/InfoPages"), "HelpPage");
const ResourcesPage = named(() => import("./pages/InfoPages"), "ResourcesPage");
const HandoutsPage = named(() => import("./pages/instructor/HandoutsPage"), "HandoutsPage");
const PrintPacksPage = named(() => import("./pages/instructor/PrintPacksPage"), "PrintPacksPage");
const LoginPage = named(() => import("./pages/AccountPages"), "LoginPage");
const RegisterPage = named(() => import("./pages/AccountPages"), "RegisterPage");
const ForgotPage = named(() => import("./pages/AccountPages"), "ForgotPage");
const ResetPage = named(() => import("./pages/AccountPages"), "ResetPage");
const AccountPage = named(() => import("./pages/AccountPages"), "AccountPage");
const ProgressPage = named(() => import("./pages/student/ProgressPage"), "ProgressPage");
const MyAssignmentsPage = named(() => import("./pages/student/AssignmentsPage"), "MyAssignmentsPage");
const TakeAssignmentPage = named(() => import("./pages/student/AssignmentsPage"), "TakeAssignmentPage");
const StudentsPage = named(() => import("./pages/instructor/StudentsPage"), "StudentsPage");
const StudentPage = named(() => import("./pages/instructor/StudentPage"), "StudentPage");
const AssignmentsPage = named(() => import("./pages/instructor/AssignmentsPage"), "AssignmentsPage");
const AssignmentPage = named(() => import("./pages/instructor/AssignmentsPage"), "AssignmentPage");
const OverviewPage = named(() => import("./pages/admin/OverviewPage"), "OverviewPage");
const AuditPage = named(() => import("./pages/admin/OverviewPage"), "AuditPage");
const UsersPage = named(() => import("./pages/admin/UsersPage"), "UsersPage");
const RosterPage = named(() => import("./pages/admin/RosterPage"), "RosterPage");
const CardsPage = named(() => import("./pages/admin/CardsPage"), "CardsPage");
const SitePage = named(() => import("./pages/admin/SitePage"), "SitePage");

/** Convenience only: the API enforces every permission itself. */
function RequireRole({ roles }: { roles?: Role[] }) {
  const { user } = useSession();
  const { pathname } = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />;
  if (roles && !roles.includes(user.role)) {
    return <PageTitle lead="Your account doesn’t have access to this page.">Not available</PageTitle>;
  }
  return <Outlet />;
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DictionaryPage key="dictionary" />} />
        <Route path="favorites" element={<DictionaryPage key="favorites" favorites />} />
        <Route path="practice" element={<StudioPage />} />
        <Route path="interpreter" element={<InterpreterPage />} />
        <Route path="trade" element={<TradePage />} />
        <Route path="flashcards" element={<FlashcardsPage />} />
        <Route path="quiz" element={<QuizPage />} />
        <Route path="missed" element={<MissedPage />} />
        <Route path="start" element={<ApprenticePage />} />
        <Route path="languages" element={<LanguagesPage />} />
        <Route path="help" element={<HelpPage />} />
        <Route path="resources" element={<ResourcesPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPage />} />
        <Route path="reset-password/:uid/:token" element={<ResetPage />} />
        <Route element={<RequireRole />}>
          <Route path="account" element={<AccountPage />} />
        </Route>
        <Route element={<RequireRole roles={["student"]} />}>
          <Route path="progress" element={<ProgressPage />} />
          <Route path="assignments" element={<MyAssignmentsPage />} />
          <Route path="assignments/:id" element={<TakeAssignmentPage />} />
        </Route>
        <Route element={<RequireRole roles={["instructor", "admin"]} />}>
          <Route path="handouts" element={<HandoutsPage />} />
          <Route path="handouts/packs" element={<PrintPacksPage />} />
          <Route path="instructor" element={<StudentsPage />} />
          <Route path="instructor/students/:id" element={<StudentPage />} />
        </Route>
        <Route element={<RequireRole roles={["instructor"]} />}>
          <Route path="instructor/assignments" element={<AssignmentsPage />} />
          <Route path="instructor/assignments/:id" element={<AssignmentPage />} />
        </Route>
        <Route path="admin" element={<RequireRole roles={["admin"]} />}>
          <Route index element={<OverviewPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="roster" element={<RosterPage />} />
          <Route path="cards" element={<CardsPage />} />
          <Route path="site" element={<SitePage />} />
          <Route path="audit" element={<AuditPage />} />
        </Route>
        <Route path="*" element={<PageTitle lead="Check the address, or choose a page from the menu.">Page not found</PageTitle>} />
      </Route>
    </Routes>
  );
}
