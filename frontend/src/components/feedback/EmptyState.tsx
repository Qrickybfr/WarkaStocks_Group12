
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({
  title = "Nothing here yet",
  description = "There are no records to display.",
  action,
}: EmptyStateProps) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
      <Inbox size={36} className="text-muted-foreground" />

      <h3 className="font-semibold">{title}</h3>

      <p className="text-sm text-muted-foreground">
        {description}
      </p>

      {action}
    </div>
  );
}
