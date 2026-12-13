import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Home() {
  const role = await getRole();
  redirect(role ? ROLE_HOME[role] : "/login");
}
