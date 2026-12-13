import Link from "next/link";

// Owner: Ezbel
// Build: business details and owner details, password of at least 10
// characters, and a "waiting for approval" message after submitting.
export default function RegisterBusinessPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold">Register your business</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Placeholder page (Owner: Ezbel).
      </p>
      <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>Business name, phone and address</li>
        <li>Owner name, email and password (at least 10 characters)</li>
        <li>After submitting, show: your business is waiting for approval</li>
      </ul>
      <p className="mt-5 text-sm">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
