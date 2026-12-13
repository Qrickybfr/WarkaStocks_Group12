import Link from "next/link";
import { DemoLogin } from "@/components/auth/DemoLogin";

// Owner: Ezbel
// Build the real form here: email and password, an error message for wrong
// credentials, and messages for an inactive business and an expired session.
// Until the backend is connected, the buttons below let everyone enter as a role.
export default function LoginPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Temporary sign-in: choose a role to look around.
      </p>
      <div className="mt-5">
        <DemoLogin />
      </div>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        New business?{" "}
        <Link href="/register-business" className="font-medium text-primary hover:underline">
          Register
        </Link>
      </p>
    </div>
  );
}
