
import { getRole } from "@/lib/session";
import { redirect } from "next/navigation";
import ProductsClient from "@/components/products/ProductsClient";

export default async function Page() {
  const role = await getRole();

  if (!role) {
    redirect("/login");
  }

  return <ProductsClient role={role} />;
}
