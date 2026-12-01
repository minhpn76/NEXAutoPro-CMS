"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Banknote, ChartNoAxesCombined, Globe, KeyRound, LogOut, Package, Receipt, ScrollText, Users } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { signOut } from "@/app/admin/login/actions";

const NAV = [
  { href: "/admin", label: "Tổng quan", icon: ChartNoAxesCombined },
  { href: "/admin/revenue", label: "Doanh thu", icon: Banknote },
  { href: "/admin/users", label: "Người dùng", icon: Users },
  { href: "/admin/countries", label: "Quốc gia", icon: Globe },
  { href: "/admin/plans", label: "Gói", icon: Package },
  { href: "/admin/orders", label: "Đơn hàng", icon: Receipt },
  { href: "/admin/codes", label: "Mã kích hoạt", icon: KeyRound },
  { href: "/admin/audit", label: "Nhật ký", icon: ScrollText },
];

export function AppSidebar({ email }: { email: string }) {
  const path = usePathname();
  const active = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  return (
    <Sidebar>
      <SidebarHeader>
        <div className="px-2 py-1.5">
          <div className="font-semibold">NEXAuto CMS</div>
          <div className="truncate text-xs text-muted-foreground">{email}</div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton isActive={active(item.href)} render={<Link href={item.href} />}>
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <form action={signOut}>
          <SidebarMenuButton type="submit">
            <LogOut />
            <span>Đăng xuất</span>
          </SidebarMenuButton>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}
