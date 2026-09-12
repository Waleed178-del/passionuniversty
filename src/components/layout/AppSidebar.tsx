import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Activity,
  Bot,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Home,
  Library,
  LayoutDashboard,
  GraduationCap,
  Users,
  UserCog,
  BookOpen,
  FolderTree,
  Landmark,
  BookMarked,
  ClipboardList,
  FileCheck2,
  Inbox,
  FileText,
  FileUp,
  Bell,
  MessageSquare,
  FileCog,
  BarChart3,
  PieChart,
  Shield,
  Settings,
  Wallet,
  UserCheck,
  CalendarClock,
  ShieldAlert,
  LifeBuoy,
  ListOrdered,
  IdCard,
  Megaphone,
  ShieldCheck,

} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuth, type AppRole } from "@/contexts/AuthContext";
import { departmentOwns } from "@/lib/roles";
import piusadLogo from "@/assets/piusad-logo.png?format=webp&w=128&quality=85&as=url";

type NavItem = {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  roles?: AppRole[];
  /**
   * Functional area. A generic `staff` account only sees areas its department
   * owns; specific sub-roles (registrar, exam_board, …) and admins are
   * unaffected. The database still enforces the real access rules.
   */
  area?: string;
  /** Only shown when the signed-in account has its own application record. */
  requiresOwnApplication?: boolean;
};

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "overview",
    items: [
      { to: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
      { to: "/calendar", labelKey: "nav.calendar", icon: CalendarDays },
    ],
  },
  {
    section: "academic",
    items: [
      {
        to: "/admissions",
        area: "admissions",
        labelKey: "nav.admissions",
        icon: FileCheck2,
        roles: ["staff", "super_admin"],
      },
      {
        // Students reach the same route, which renders their own applicant
        // view. Hidden when the account has no application record so the
        // entry is never a dead link.
        to: "/admissions",
        area: "admissions",
        labelKey: "nav.myApplication",
        icon: FileCheck2,
        roles: ["student"],
        requiresOwnApplication: true,
      },
      {
        to: "/admissions-audit",
        area: "admissions",
        labelKey: "nav.admissionsAudit",
        icon: ShieldAlert,
        roles: ["staff", "super_admin"],
      },
      {
        to: "/students",
        area: "students",
        labelKey: "nav.students",
        icon: Users,
        roles: ["staff", "super_admin", "teacher", "trainer"],
      },
      {
        to: "/teachers",
        area: "students",
        labelKey: "nav.teachers",
        icon: UserCog,
        roles: ["staff", "super_admin"],
      },
      {
        to: "/programs",
        area: "curriculum",
        labelKey: "nav.programs",
        icon: FolderTree,
        // QA v1.2 item 14: catalog administration is staff tooling — students
        // browse the public catalog instead.
        roles: ["staff", "super_admin", "teacher", "trainer"],
      },
      {
        to: "/faculties",
        area: "curriculum",
        labelKey: "nav.faculties",
        icon: Landmark,
        roles: ["staff", "super_admin", "teacher", "trainer"],
      },
      { to: "/courses", labelKey: "nav.courses", icon: BookOpen },
      { to: "/enrollments", labelKey: "nav.enrollments", icon: ClipboardList },
      { to: "/course-selection", labelKey: "nav.courseSelection", icon: ListOrdered },
      {
        to: "/curriculum",
        area: "curriculum",
        labelKey: "nav.curriculum",
        icon: FolderTree,
        roles: ["staff", "super_admin", "teacher", "trainer"],
      },
    ],
  },
  {
    section: "learning",
    items: [
      { to: "/learning", labelKey: "nav.learning", icon: BookMarked },
      { to: "/assignments", labelKey: "nav.assignments", icon: ClipboardList },
      { to: "/exams", labelKey: "nav.exams", icon: GraduationCap },
      {
        to: "/grading",
        area: "grades",
        labelKey: "nav.grading",
        icon: ClipboardList,
        roles: ["teacher", "trainer", "staff", "super_admin"],
      },
      {
        to: "/gradebook",
        area: "grades",
        labelKey: "nav.gradebook",
        icon: BookMarked,
        roles: ["teacher", "trainer", "staff", "super_admin"],
      },
      { to: "/attendance", labelKey: "nav.attendance", icon: UserCheck },
      { to: "/timetable", labelKey: "nav.timetable", icon: CalendarClock },
      {
        to: "/proctoring",
        area: "integrity",
        labelKey: "nav.proctoring",
        icon: ShieldAlert,
        roles: ["teacher", "trainer", "staff", "super_admin"],
      },
      {
        to: "/teaching",
        labelKey: "nav.teaching",
        icon: GraduationCap,
        roles: ["teacher", "trainer", "department_head", "dean", "super_admin"],
      },
    ],
  },
  {
    section: "services",
    items: [
      { to: "/requests", labelKey: "nav.requests", icon: Inbox },
      { to: "/support", labelKey: "nav.support", icon: LifeBuoy },
      { to: "/id-card", labelKey: "nav.idCard", icon: IdCard, roles: ["student"] },
      {
        to: "/id-cards",
        area: "documents",
        labelKey: "nav.idCards",
        icon: IdCard,
        roles: ["staff", "student_affairs", "registrar", "super_admin"],
      },
      { to: "/fees", labelKey: "nav.fees", icon: Wallet },
      { to: "/library", labelKey: "nav.library", icon: BookOpen },
      {
        to: "/alumni",
        labelKey: "nav.alumni",
        icon: GraduationCap,
        roles: ["super_admin", "admin", "registrar", "student_affairs"],
      },
      { to: "/surveys", labelKey: "nav.surveys", icon: ClipboardList },
      { to: "/documents", labelKey: "nav.documents", icon: FileText },
      { to: "/data-protection", labelKey: "nav.dataProtection", icon: ShieldCheck },
      { to: "/notifications", labelKey: "nav.notifications", icon: Bell },
      { to: "/portal", labelKey: "nav.portal", icon: GraduationCap, roles: ["student"] },
      { to: "/announcements", labelKey: "nav.announcements", icon: Megaphone },
      { to: "/office-hours", labelKey: "nav.officeHours", icon: CalendarClock },
      { to: "/messaging", labelKey: "nav.messaging", icon: MessageSquare },
      { to: "/assistant", labelKey: "nav.assistant", icon: Bot },
    ],
  },
  {
    section: "admin",
    items: [
      {
        to: "/cms",
        labelKey: "nav.cms",
        icon: FileCog,
        roles: ["staff", "super_admin"],
      },
      { to: "/reports", labelKey: "nav.reports", icon: BarChart3, roles: ["staff", "super_admin"] },
      {
        to: "/bulk",
        area: "enrolment",
        labelKey: "nav.bulk",
        icon: FileUp,
        roles: [
          "staff",
          "registrar",
          "super_admin",
          "dean",
          "department_head",
          "teacher",
          "trainer",
        ],
      },
      {
        to: "/analytics",
        labelKey: "nav.analytics",
        icon: PieChart,
        roles: ["staff", "super_admin"],
      },
      {
        to: "/administration",
        labelKey: "nav.administration",
        icon: Shield,
        roles: ["super_admin", "admin"],
      },
      {
        to: "/security-audit",
        labelKey: "nav.securityAudit",
        icon: ShieldAlert,
        roles: ["staff", "super_admin"],
      },
      {
        to: "/ops",
        labelKey: "nav.ops",
        icon: Activity,
        roles: ["super_admin", "admin"],
      },
      {
        to: "/knowledge-base",
        labelKey: "nav.knowledgeBase",
        icon: Library,
        roles: ["staff", "super_admin", "teacher", "trainer"],
      },
      { to: "/settings", labelKey: "nav.settings", icon: Settings },
    ],
  },
];

export function AppSidebar() {
  const { t } = useTranslation();
  const { hasAnyRole, hasRole, department, user } = useAuth();
  const { data: hasOwnApplication } = useQuery({
    queryKey: ["my-student-exists", user?.id],
    enabled: !!user && hasRole("student"),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { isMobile, setOpenMobile } = useSidebar();
  // On mobile the full nav is overwhelming: show Overview plus the section
  // containing the current page, with the rest behind a toggle.
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const canSee = (item: NavItem) => {
    if (item.roles && !hasAnyRole(item.roles)) return false;
    if (item.requiresOwnApplication && !hasOwnApplication) return false;
    if (!item.area || !department) return true;
    if (hasRole("super_admin") || hasRole("admin")) return true;
    // A specific operational sub-role outranks the department filter.
    const specific = (item.roles ?? []).some(
      (r) => r !== "staff" && r !== "student" && r !== "teacher" && hasRole(r),
    );
    if (specific) return true;
    if (!hasRole("staff")) return true;
    return departmentOwns(department, item.area);
  };
  const isActiveItem = (item: NavItem) =>
    pathname === item.to || pathname.startsWith(item.to + "/");
  const activeSection = NAV.find((g) => g.items.some(isActiveItem))?.section;
  const groupVisible = (section: string) =>
    !isMobile || mobileExpanded || section === "overview" || section === activeSection;
  // On mobile the sidebar is a sheet overlay: keep it from covering the page
  // the user just navigated to.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-3">
          <img
            src={piusadLogo}
            alt="PIUSAD"
            className="h-10 w-10 rounded-md object-contain bg-white shrink-0"
          />
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold text-sidebar-foreground">
              {t("app.shortName")}
            </span>
            <span className="text-[10px] text-sidebar-foreground/70">{t("app.tagline")}</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {NAV.map((group) => {
          const visible = group.items.filter(canSee);
          if (!visible.length || !groupVisible(group.section)) return null;
          return (
            <SidebarGroup key={group.section}>
              <SidebarGroupLabel>{t(`sidebar.${group.section}`)}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visible.map((item) => {
                    const active = isActiveItem(item);
                    return (
                      <SidebarMenuItem key={item.labelKey}>
                        <SidebarMenuButton asChild isActive={active}>
                          <Link to={item.to} onClick={closeOnMobile}>
                            <item.icon />
                            <span className="truncate">{t(item.labelKey)}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
        {isMobile ? (
          <div className="px-2 pb-2">
            <button
              type="button"
              onClick={() => setMobileExpanded((v) => !v)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              {mobileExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              {t(mobileExpanded ? "sidebar.showLess" : "sidebar.showMore")}
            </button>
          </div>
        ) : null}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link to="/" onClick={closeOnMobile}>
                <Home />
                <span className="truncate">{t("sidebar.publicSite")}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
