import {
  Boxes,
  Building2,
  Camera,
  ChartColumn,
  CirclePlus,
  ClipboardList,
  LayoutDashboard,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NavIconName } from "@/lib/permissions";

export const navIcons: Record<NavIconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  businesses: Building2,
  approvals: ShieldCheck,
  products: Package,
  stock: Boxes,
  orders: ShoppingCart,
  newSale: CirclePlus,
  customers: Users,
  purchases: ClipboardList,
  restock: TrendingUp,
  import: Camera,
  reports: ChartColumn,
  settings: Settings,
};
