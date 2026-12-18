import type { CompanySettings } from "@/types";

export const DEFAULT_SETTINGS: CompanySettings = {
  documentTemplate: "default",
  name: "Muhammad Arif Shafi Technical Services L.L.C.",
  nameArabic: "محمد عارف شافي للخدمات الفنية ذ.م.م",
  logo: "/brand/logo.png",
  address: "624549, Bur Dubai, DXB, United Arab Emirates",
  phone: "+971 55 5911642",
  email: "sales.mastechservice@gmail.com",
  trn: "104028171700003",
  supplierNo: "V001444",
  website: "www.mashafitech.com",
  signatoryName: "Muhammad Arif Shafi",
  signature: "/brand/signature.png",
  stamp: "/brand/stamp.png",
  bank: {
    bankName: "Habib Bank AG Zurich",
    accountType: "Current Account",
    accountName: "MUHAMMAD ARIF SHAFI TECHNICAL SERVICES LLC",
    currencySwift: "AED / HBZUAEAD",
    accountNumber: "02-03-07-020311-105-0979021",
    iban: "AE170290790210500979021",
  },
  vatPercent: 5,
  currency: "AED",
  prefixes: {
    quotation: "MASTS-QT-",
    delivery_note: "MASTS-DN-",
    tax_invoice: "MASTS-INV-",
  },
};

