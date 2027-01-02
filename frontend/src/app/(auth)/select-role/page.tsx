import { redirect } from "next/navigation";
import { BackendWarmup } from "@/components/auth/BackendWarmup";
import { RoleEntry } from "@/components/auth/RoleEntry";
import { RoleSelection } from "@/components/auth/RoleSelection";
import {
  ROLE_HOME,
  getAllowedActiveRoles,
  hasBothStaffRoles,
} from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const instant = false;

export default async function SelectRolePage() {
  const session = await getSession();
  if (!session) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <BackendWarmup />
        <RoleEntry />
      </div>
    );
  }
  if (session.mustChangePassword) redirect("/change-password");

  const realRole = session.realRole ?? session.role;
  if (!hasBothStaffRoles(realRole, session.realRoles)) {
    redirect(ROLE_HOME[session.role]);
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
      <RoleSelection
        roles={getAllowedActiveRoles(realRole, session.realRoles)}
        userName={session.userName ?? null}
      />
    </div>
  );
}
