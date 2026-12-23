
import { getRole } from "@/lib/session";
import { ProductsPage } from "@/components/products/ProductsPage";

export default async function Page() {
  const role = await getRole();

  return <ProductsPage role={role} />;
}
