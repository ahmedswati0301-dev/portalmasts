import { describe, expect, it } from "vitest";

import type { CompanySettings, ProfileSettings } from "@/types";
import { buildProfilePortfolioPdf } from "./profile-portfolio";

const profile: ProfileSettings = {
  fullName: "Alex Morgan",
  designation: "Software Developer & Manager",
  phone: "+971 50 123 4567",
  photo: "",
  bio: "Experienced software and operations manager.",
  skills: "Software development\nTeam leadership",
  experience: "Software Manager | Example Company | 2021-Present",
  education: "Bachelor of Science | Example University | 2020",
  certifications: "Project Management Professional | PMI | 2022",
};

const company: CompanySettings = {
  name: "Example Company LLC",
  nameArabic: "",
  logo: "",
  address: "Dubai, United Arab Emirates",
  phone: "+1 555 010 1234",
  email: "contact@example.com",
  trn: "100000000000003",
  supplierNo: "SUP-100",
  website: "https://example.com",
  signatoryName: "",
  signature: "",
  stamp: "",
  bank: {
    bankName: "",
    accountType: "",
    accountName: "",
    currencySwift: "",
    accountNumber: "",
    iban: "",
  },
  vatPercent: 5,
  currency: "AED",
  prefixes: { quotation: "Q-", delivery_note: "DN-", tax_invoice: "INV-" },
};

async function readPdfText(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("buildProfilePortfolioPdf", () => {
  it("exports employee and company information as readable CV text", async () => {
    const pdf = await buildProfilePortfolioPdf(profile, "alex@example.com", company);
    const text = await readPdfText(pdf);

    expect(text).toContain("Alex Morgan");
    expect(text).toContain("alex@example.com");
    expect(text).toContain("PROFESSIONAL EXPERIENCE");
    expect(text).toContain("EDUCATION");
    expect(text).toContain("CERTIFICATIONS");
    expect(text).toContain("Example Company LLC");
    expect(text).toContain("Tax Registration Number");
    const mediaBox = text.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    expect(Number(mediaBox?.[1])).toBeCloseTo(595.28, 2);
    expect(Number(mediaBox?.[2])).toBeCloseTo(841.89, 2);
    expect(text).toContain("Page 1 of 1");
  });

  it("adds page numbers when the CV spans multiple pages", async () => {
    const longProfile = {
      ...profile,
      experience: Array.from(
        { length: 100 },
        (_, index) => `Software Manager ${index + 1} | Example Company | 2021-Present`,
      ).join("\n"),
    };
    const pdf = await buildProfilePortfolioPdf(longProfile, "alex@example.com", company);
    const text = await readPdfText(pdf);

    expect(text).toMatch(/Page 1 of [2-9]/);
  });
});
