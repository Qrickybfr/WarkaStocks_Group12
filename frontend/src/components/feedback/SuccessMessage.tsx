
import { CheckCircle2 } from "lucide-react";

export function SuccessMessage({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg bg-success-soft p-3 text-sm text-success"
    >
      <CheckCircle2 size={18} />
      {message}
    </div>
  );
}
