import {
  ArrowLeftRight, BookOpen, ClipboardCheck, ClipboardList, Copy, Globe, GraduationCap, HelpCircle, History,
  LayoutDashboard, LogIn, type LucideIcon, Menu, PencilRuler, Presentation, Route as RouteIcon, ScrollText, Settings,
  Sparkles, Star, SwatchBook, UserRound, Users,
} from "lucide-react";
import { type MouseEvent, Suspense, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMeta, useSite } from "../api/queries";
import type { Role } from "../api/types";
import { useLanguage } from "../state/language";
import { useSession } from "../state/session";
import { GuestImportBanner } from "./GuestImportBanner";
import { Loading } from "./ui";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Key administrators use to hide the page. */
  page?: string;
  roles?: Role[];
}

const PORTAL: NavItem[] = [
  { to: "/progress", label: "My Progress", icon: LayoutDashboard, roles: ["student"] },
  { to: "/assignments", label: "My Assignments", icon: ClipboardList, roles: ["student"] },
  { to: "/instructor", label: "My Students", icon: Users, roles: ["instructor"] },
  { to: "/instructor/assignments", label: "Assignments", icon: ClipboardList, roles: ["instructor"] },
  { to: "/admin", label: "Admin Overview", icon: LayoutDashboard, roles: ["admin"] },
  { to: "/admin/users", label: "Accounts", icon: Users, roles: ["admin"] },
  { to: "/admin/roster", label: "Class Rosters", icon: GraduationCap, roles: ["admin"] },
  { to: "/instructor", label: "Student Progress", icon: ClipboardCheck, roles: ["admin"] },
  { to: "/admin/cards", label: "Cards and Translations", icon: SwatchBook, roles: ["admin"] },
  { to: "/admin/site", label: "Site and Layout", icon: Settings, roles: ["admin"] },
  { to: "/admin/audit", label: "Audit Log", icon: ScrollText, roles: ["admin"] },
];

const LEARN: NavItem[] = [
  { to: "/", label: "Dictionary", icon: BookOpen, page: "dictionary" },
  { to: "/practice", label: "One trade. Many languages.", icon: Sparkles, page: "studio" },
  { to: "/interpreter", label: "Live Interpreter", icon: ArrowLeftRight, page: "interpreter" },
  { to: "/trade", label: "Trade Learning", icon: PencilRuler, page: "trade" },
  { to: "/flashcards", label: "Flashcards", icon: Copy, page: "flash" },
  { to: "/quiz", label: "Practice Quizzes", icon: ClipboardCheck, page: "quiz" },
  { to: "/missed", label: "Practice Missed Terms", icon: History, page: "missed" },
  { to: "/handouts", label: "Instructor Mode", icon: Presentation, page: "instructor", roles: ["instructor", "admin"] },
  { to: "/favorites", label: "Favorites", icon: Star, page: "favorites" },
  { to: "/start", label: "Start Here for Apprentices", icon: RouteIcon, page: "apprentice" },
  { to: "/languages", label: "Languages", icon: Globe, page: "languages" },
  { to: "/help", label: "Help", icon: HelpCircle, page: "help" },
];

function Navigation({ items, label }: { items: NavItem[]; label: string }) {
  const { t } = useLanguage();
  const { user } = useSession();
  const hidden = useSite().data?.hidden_pages ?? [];
  const visible = items.filter(
    (item) => (!item.roles || (user && item.roles.includes(user.role))) && !(item.page && hidden.includes(item.page)),
  );
  if (!visible.length) return null;
  return (
    <nav aria-label={label}>
      {visible.map(({ to, label: text, icon: Icon }) => (
        <NavLink key={to} to={to} end={["/", "/admin", "/instructor"].includes(to)}>
          <span className="nav-icon"><Icon aria-hidden size={17} /></span>{t(text)}
        </NavLink>
      ))}
    </nav>
  );
}

function LanguageShortcut() {
  const { display, setDisplay, languages, nativeNameOf } = useLanguage();
  return (
    <div className="row language-shortcut">
      <label className="inline">
        <span className="sr-only">Display language</span>
        <select value={display} onChange={(event) => setDisplay(event.target.value)}>
          {languages.map((language) => (
            <option key={language.code} value={language.code}>{nativeNameOf(language.code)}</option>
          ))}
        </select>
      </label>
      {display !== "en" && <button type="button" onClick={() => setDisplay("en")} lang="en">English</button>}
    </div>
  );
}

const ADMIN_CLICKS = 5;
const CLICK_PAUSE = 3000;

/** Five clicks on the logo open the admin area, as in the original app. Sites that require a password show the sign-in page. */
function Wordmark() {
  const { user, openAdmin } = useSession();
  const navigate = useNavigate();
  const clicks = useRef({ count: 0, last: 0 });
  const onClick = async (event: MouseEvent) => {
    const now = Date.now();
    const count = now - clicks.current.last > CLICK_PAUSE ? 1 : clicks.current.count + 1;
    clicks.current = { count, last: now };
    if (count < ADMIN_CLICKS) return;
    clicks.current.count = 0;
    event.preventDefault();
    const opened = user?.role === "admin" || (await openAdmin().then(() => true, () => false));
    if (opened) navigate("/admin");
    else navigate("/login", { state: { admin: true } });
  };
  return (
    <NavLink to="/" className="wordmark" aria-label="BuildLingo home" onClick={onClick}>BUILD<span>LINGO<i aria-hidden /></span></NavLink>
  );
}

export function Layout() {
  const { t } = useLanguage();
  const { user } = useSession();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const layout = useSite().data?.layout ?? {};
  const terms = useMeta().data?.term_count;

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div
      className="shell" data-sidebar={layout.sidebar} data-columns={layout.columns}
      style={{
        ...(layout.spacing ? { "--card-gap": `${layout.spacing}px` } : {}),
        ...(layout.width ? { "--content-width": `${layout.width}px` } : {}),
      } as React.CSSProperties}
    >
      <a className="skip" href="#main">Skip to content</a>
      <aside className="side">
        <div className="row between">
          <Wordmark />
          <button
            type="button" className="menu-toggle" aria-expanded={open} aria-controls="workspace-menu"
            onClick={() => setOpen(!open)}
          >
            <Menu aria-hidden size={18} /> {t("Menu")}
          </button>
        </div>
        <div id="workspace-menu" className={open ? "menu open" : "menu"}>
          <Navigation items={PORTAL} label="My workspace" />
          <Navigation items={LEARN} label="Learning tools" />
          <LanguageShortcut />
          <img className="citf" src="/brand/citf.png" width="1422" height="500" alt="Carpenters International Training Fund" />
        </div>
      </aside>
      <div className="content">
        <header className="top">
          <img src="/brand/logo.png" width="80" height="80" alt="" />
          <div className="masthead">
            <strong>Multilingual Construction Dictionary</strong>
            <small>ESL Learning Platform</small>
          </div>
          <NavLink to={user ? "/account" : "/login"} className="button">
            {user ? <UserRound aria-hidden size={18} /> : <LogIn aria-hidden size={18} />}
            {user ? user.first_name || "Account" : "Sign in"}
          </NavLink>
          {terms && <div className="term-count"><strong>{terms.toLocaleString()}</strong> Vocabulary terms</div>}
        </header>
        <main id="main" tabIndex={-1}>
          <GuestImportBanner />
          <Suspense fallback={<Loading />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
}
