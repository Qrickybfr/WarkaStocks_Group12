import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/lib/permissions";
import { getMustChangePassword, getRole } from "@/lib/session";

export default async function Home() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (await getMustChangePassword()) redirect("/change-password");
  redirect(ROLE_HOME[role]);
}
