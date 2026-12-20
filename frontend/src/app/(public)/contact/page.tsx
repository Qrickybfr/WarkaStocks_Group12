import { Mail, MapPin, Phone } from "lucide-react";
import { ContactAdminChat } from "@/components/public/ContactAdminChat";
import { getSession } from "@/lib/session";

const CONTACT_DETAILS = [
  {
    title: "Email",
    value: "warkastocks@gmail.com",
    Icon: Mail,
  },
  {
    title: "Phone",
    value: "0912345678",
    Icon: Phone,
  },
  {
    title: "Location",
    value: "Location to be confirmed",
    Icon: MapPin,
  },
] as const;

export default async function ContactPage() {
  const session = await getSession();
  const canSendMessages =
    session?.role === "BUSINESS_ADMIN" &&
    session.business?.status === "ACTIVE";

  return (
    <div className="bg-background">
      <div className="border-b border-border bg-secondary/65 px-5 py-14 text-center sm:px-8 sm:py-16 lg:px-12">
        <div className="mx-auto max-w-3xl">
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
            Let&apos;s Talk Business
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            A little help goes{" "}
            <span className="italic text-primary">a long way.</span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Have a question about Warka Stocks or your business account? Reach
            out using our contact details or message the System Admin directly.
          </p>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-7xl gap-8 px-6 py-12 sm:py-16 lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:px-10">
        <div className="space-y-4">
          {CONTACT_DETAILS.map(({ title, value, Icon }) => (
            <div
              key={title}
              className="flex items-start gap-4 rounded-2xl border border-border bg-card p-5 shadow-xs"
            >
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                <Icon className="size-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-base font-bold text-foreground">
                  {title}
                </h2>
                <p className="mt-0.5 text-sm font-medium text-primary">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </div>

        <ContactAdminChat
          canSendMessages={canSendMessages}
          businessName={session?.business?.name ?? null}
        />
      </div>
    </div>
  );
}
