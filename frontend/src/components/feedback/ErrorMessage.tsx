
import { AlertCircle } from "lucide-react";

export function ErrorMessage({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-lg bg-danger-soft p-3 text-sm text-danger"
    >
      <AlertCircle size={18} />
      {message}
    </div>
  );
}
