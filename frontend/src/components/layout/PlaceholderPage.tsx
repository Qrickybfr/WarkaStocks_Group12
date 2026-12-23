// Shown on every page until its owner builds the real screen.
// Delete the <PlaceholderPage /> and write your page in its place.

import { PageHeader } from "./PageHeader";

export type Owner = "Ezbel" | "Kebron" | "Lensa";

export function PlaceholderPage({
  title,
  description,
  owner,
  roles,
  items,
}: {
  title: string;
  description: string;
  owner: Owner;
  roles: string;
  items: string[];
}) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <section className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-primary px-2.5 py-1 font-medium text-primary-foreground">
            Owner: {owner}
          </span>
          <span className="rounded-full bg-secondary px-2.5 py-1 font-medium text-secondary-foreground">
            Roles: {roles}
          </span>
          <span className="rounded-full bg-warning-soft px-2.5 py-1 font-medium text-warning">
            Placeholder
          </span>
        </div>
        <h2 className="mb-2 text-sm font-semibold">What goes on this page</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
