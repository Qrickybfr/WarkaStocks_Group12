import { PageHeader } from "@/components/layout/PageHeader";
import { NewSaleForm } from "@/components/orders/NewSaleForm";

// Owner: Lensa
export default function Page() {
  async function handleConfirm() {
    "use server";
    // TODO: connect to POST /orders API
  }

  return (
    <div>
      <PageHeader title="New sale" />
      <NewSaleForm
        products={[]}
        customers={[]}
        locations={[]}
        stock={[]}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
