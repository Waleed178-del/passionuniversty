import { Link, useRouterState } from "@tanstack/react-router";
import {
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
  Bell,
  MessageSquare,
  Sparkles,
  FileCog,
  BarChart3,
  PieChart,
  Shield,
  Settings,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useAuth, type AppRole } from "@/contexts/AuthContext";

type NavItem = {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  roles?: AppRole[];
};

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "overview",
    items: [{ to: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard }],
  },
  {
    section: "academic",
    items: [
      {
        to: "/admissions",
        labelKey: "nav.admissions",
        icon: FileCheck2,
        roles: ["staff", "super_admin", "student"],
      },
      {
        to: "/students",
        labelKey: "nav.students",
        icon: Users,
        roles: ["staff", "super_admin", "teacher"],
      },
      {
        to: "/teachers",
        labelKey: "nav.teachers",
        icon: UserCog,
        roles: ["staff", "super_admin"],
      },
      { to: "/programs", labelKey: "nav.programs", icon: FolderTree },
      { to: "/faculties", labelKey: "nav.faculties", icon: Landmark },
      { to: "/courses", labelKey: "nav.courses", icon: BookOpen },
    ],
  },
  {
    section: "learning",
    items: [
      { to: "/learning", labelKey: "nav.learning", icon: BookMarked },
      { to: "/assignments", labelKey: "nav.assignments", icon: ClipboardList },
      { to: "/exams", labelKey: "nav.exams", icon: GraduationCap },
    ],
  },
  {
    section: "services",
    items: [
      { to: "/requests", labelKey: "nav.requests", icon: Inbox },
      { to: "/documents", labelKey: "nav.documents", icon: FileText },
      { to: "/notifications", labelKey: "nav.notifications", icon: Bell },
      { to: "/messaging", labelKey: "nav.messaging", icon: MessageSquare },
      { to: "/ai", labelKey: "nav.ai", icon: Sparkles },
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
      { to: "/analytics", labelKey: "nav.analytics", icon: PieChart, roles: ["staff", "super_admin"] },
      { to: "/administration", labelKey: "nav.administration", icon: Shield, roles: ["super_admin"] },
      { to: "/settings", labelKey: "nav.settings", icon: Settings },
    ],
  },
];

export function AppSidebar() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const canSee = (item: NavItem) => !item.roles || hasAnyRole(item.roles);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground font-bold">
            PIU
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold text-sidebar-foreground">
              {t("app.shortName")}
            </span>
            <span className="text-[10px] text-sidebar-foreground/70">
              {t("app.tagline")}
            </span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {NAV.map((group) => {
          const visible = group.items.filter(canSee);
          if (!visible.length) return null;
          return (
            <SidebarGroup key={group.section}>
              <SidebarGroupLabel>{t(`nav.${group.section === "overview" ? "dashboard" : group.section === "academic" ? "programs" : group.section === "learning" ? "learning" : group.section === "services" ? "requests" : "administration"}`)}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visible.map((item) => {
                    const active =
                      pathname === item.to || pathname.startsWith(item.to + "/");
                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton asChild isActive={active}>
                          <Link to={item.to}>
                            <item.icon />
                            <span>{t(item.labelKey)}</span>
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
      </SidebarContent>
    </Sidebar>
  );
}
