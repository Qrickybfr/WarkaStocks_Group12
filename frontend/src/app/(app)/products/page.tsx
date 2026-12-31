import { getRole } from "@/lib/session";
import { ProductsPage } from "@/components/products/ProductsPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const [role, { q }] = await Promise.all([getRole(), searchParams]);
  const search = typeof q === "string" ? q : "";

  // The key makes a second alert replace the search of the first.
  return <ProductsPage key={search} role={role} initialSearch={search} />;
}
