import { ContactAdminChat } from "@/components/public/ContactAdminChat";
import { ContactSection } from "@/components/public/PublicSections";

export default function ContactPage() {
  return (
    <div className="bg-background">
      <ContactSection layout="grid" />
      <ContactAdminChat />
    </div>
  );
}

