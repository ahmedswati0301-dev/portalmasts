import { describe, expect, it } from "vitest";
import { parsePurchaseOrderText } from "@/services/purchaseOrderExtraction";
import type { OwnCompany } from "@/services/extraction/types";

const own: OwnCompany = {
  name: "MAS Tech LLC",
  trn: "100000000000001",
  email: "sales@mas.example",
  phone: "+971500000000",
};

const poText = `PURCHASE ORDER
PO No.: PO-AB-001
PO Date: 24/12/2026
Buyer: Bright Buyer LLC
Contact Person: Jane Buyer
Buyer Phone: +971 50 123 4567
Buyer Email: jane@bright.example
Buyer Address: 12 Buyer Road, Dubai
Buyer TRN: 123456789012345
Supplier: MAS Tech LLC
Supplier Phone: +971 50 000 0000
Supplier TRN: 100000000000001
Quotation Ref: RQ-77
Project Ref: PROJ-22
Description Qty UOM Unit Price Amount
1 Copper cable 2 pcs 1,250.00 2,500.00
Subtotal 2,500.00
VAT 5% 125.00
Grand Total 2,625.00`;

describe("local PO extraction", () => {
  it("recognizes the buyer rather than the supplier and reads PO, date, and products", () => {
    const data = parsePurchaseOrderText(poText, own, "quotation");
    expect(data.customer.company_name).toBe("Bright Buyer LLC");
    expect(data.customer.phone).toBeNull();
    expect(data.customer.trn).toBe("123456789012345");
    expect(data.po_number).toBe("PO-AB-001");
    expect(data.po_date).toBeNull();
    expect(data.items).toMatchObject([
      { description: "Copper cable", quantity: 2, unit: "pcs", unit_price: 1250, amount: 2500 },
    ]);
    expect(data.subtotal).toBeNull();
    expect(data.vat_amount).toBeNull();
    expect(data.grand_total).toBeNull();
    expect(data.quotation_ref).toBeNull();
    expect(data.project_id).toBeNull();
  });

  it("does not treat a numeric PO identifier or date as a phone number", () => {
    const data = parsePurchaseOrderText(
      "Purchase Order\nPO Number: 123456789\nPO Date: 12/03/2026\nBuyer: Buyer Ltd\nBuyer Phone: 123456789\nSupplier: MAS Tech LLC",
      own,
      "tax_invoice",
    );
    expect(data.po_number).toBe("123456789");
    expect(data.po_date).toBeNull();
    expect(data.customer.phone).toBeNull();
  });

  it("leaves missing values empty rather than filling them from the supplier", () => {
    const data = parsePurchaseOrderText(
      "PO No.: PO-9\nSupplier: MAS Tech LLC\nSupplier Phone: +971 50 000 0000",
      own,
      "delivery_note",
    );
    expect(data.customer.company_name).toBeNull();
    expect(data.customer.phone).toBeNull();
    expect(data.items).toEqual([]);
    expect(data.grand_total).toBeNull();
  });
});
