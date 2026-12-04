import type { ProfileDesignation } from "@/types";

export const PROFILE_CONTENT: Record<ProfileDesignation, { bio: string; strengths: string[] }> = {
  "Director & CEO": {
    bio: "I provide strategic leadership, set clear business priorities, and build strong relationships with customers and colleagues. I focus on sustainable growth, dependable service, and well-managed company operations.",
    strengths: [
      "Business strategy and leadership",
      "Customer and stakeholder relationships",
      "Operational decision-making",
      "Sustainable company growth",
    ],
  },
  "Software Developer & Manager": {
    bio: "I combine hands-on software development with practical team and operations management. I build and improve digital tools, manage company email workflows, organize business documents, and help colleagues work securely and efficiently.",
    strengths: [
      "Software development and workflow improvement",
      "Company email management",
      "Business document organization and management",
      "Team coordination and digital operations",
    ],
  },
  "Business Operation Manager": {
    bio: "I coordinate day-to-day business operations, improve internal workflows, and help teams deliver reliable service. I support clear company email communication, organized document management, and consistent follow-through.",
    strengths: [
      "Daily business operations",
      "Company email and communication workflows",
      "Company document management",
      "Process improvement and team coordination",
    ],
  },
};

function isProfileDesignation(value: unknown): value is ProfileDesignation {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(PROFILE_CONTENT, value);
}

export function getProfileContent(designation: unknown) {
  return isProfileDesignation(designation) ? PROFILE_CONTENT[designation] : undefined;
}

export function getProfileBioTemplate(designation: unknown) {
  return getProfileContent(designation)?.bio ?? "";
}
