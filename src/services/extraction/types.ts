/** A run of text on one line; x0/x1 are fractions of the page width (0–1). */
export interface TextSegment {
  x0: number;
  x1: number;
  text: string;
}

export interface TextLine {
  segments: TextSegment[];
}

export interface ExtractedItem {
  code: string;
  description: string;
  qty: number;
  uom: string;
  unitPrice: number;
  amount: number;
}

/** Everything the parser could find. Empty string / 0 / [] means "not found". */
export interface ExtractedFields {
  number: string;
  date: string;
  dueDate: string;
  poNumber: string;
  reference: string;
  paymentTerms: string;
  validity: string;
  customerName: string;
  customerAddress: string;
  customerTrn: string;
  customerAttention: string;
  customerPhone: string;
  customerEmail: string;
  deliveryLocation: string;
  notes: string;
  items: ExtractedItem[];
  subtotal: number;
  vat: number;
  total: number;
  vatPercent: number;
  discount: number;
}

/** Details of the user's own company, so they are not mistaken for the customer's. */
export interface OwnCompany {
  name: string;
  trn: string;
  email: string;
  phone: string;
}

export interface ExtractionProgress {
  stage: string;
  /** 0–1 */
  progress: number;
}

export interface ExtractionResult {
  text: string;
  lines: TextLine[];
  fields: ExtractedFields;
  /** True when the text came from OCR rather than the file's own text layer */
  usedOcr: boolean;
  pageCount: number;
}
