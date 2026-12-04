import { describe, expect, it } from "vitest";

import { getProfileBioTemplate, getProfileContent } from "./profile-content";

describe("profile content", () => {
  it("returns no content for a designation no longer in the profile options", () => {
    expect(getProfileContent("Legacy role")).toBeUndefined();
    expect(getProfileBioTemplate("Legacy role")).toBe("");
  });

  it("does not treat inherited object properties as profile content", () => {
    expect(getProfileContent("__proto__")).toBeUndefined();
    expect(getProfileContent("constructor")).toBeUndefined();
  });

  it("returns content for a current designation", () => {
    expect(getProfileContent("Director & CEO")?.strengths).toContain(
      "Business strategy and leadership",
    );
    expect(getProfileBioTemplate("Director & CEO")).not.toBe("");
  });
});
