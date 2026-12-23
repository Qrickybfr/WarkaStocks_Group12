
export function LoadingState({
  message = "Loading...",
}: {
  message?: string;
}) {
  return (
    <div
      role="status"
      className="flex min-h-40 items-center justify-center gap-3 text-muted-foreground"
    >
      <div className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      {message}
    </div>
  );
}
