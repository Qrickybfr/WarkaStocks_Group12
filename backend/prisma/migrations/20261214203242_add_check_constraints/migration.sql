ALTER TABLE "StockLevel"
ADD CONSTRAINT "stock_level_quantity_non_negative" CHECK ("quantity" >= 0);

ALTER TABLE "PurchaseOrderItem"
ADD CONSTRAINT "po_item_received_lte_ordered" CHECK ("quantityReceived" <= "quantityOrdered");
