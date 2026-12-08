import type { IconName } from "@/components/icons";
import type { NavigationTab } from "./types";

export const navigationItems: { id: NavigationTab; label: string; icon: IconName }[] = [
  { id: "home", label: "Trang chủ", icon: "home" },
  { id: "members", label: "Hội viên", icon: "members" },
  { id: "notifications", label: "Thông báo", icon: "bell" },
  { id: "profile", label: "Cá nhân", icon: "user" },
];
