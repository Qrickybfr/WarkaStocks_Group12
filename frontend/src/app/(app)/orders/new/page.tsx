import { PageHeader } from "@/components/layout/PageHeader";
import { NewSaleContainer } from "@/components/orders/NewSaleContainer";

// Owner: Lensa
export default function Page() {
  return (
    <div>
      <PageHeader title="New sale" />
      <NewSaleContainer />
    </div>
  );
}
