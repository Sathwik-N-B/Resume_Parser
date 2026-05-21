import {
  matchOnlyLetterSpaceOrPeriod,
  matchEmail,
  matchPhone,
  matchUrl,
  matchGithub,
  matchLinkedIn,
} from "lib/parse-resume-from-pdf/extract-resume-from-sections/extract-profile";
import { splitDelimitedTextItems } from "lib/parse-resume-from-pdf/extract-resume-from-sections/lib/split-delimited-text-items";
import type { TextItem } from "lib/parse-resume-from-pdf/types";

const makeTextItem = (text: string) =>
  ({
    text,
  } as TextItem);

describe("extract-profile tests - ", () => {
  it("Name", () => {
    expect(
      matchOnlyLetterSpaceOrPeriod(makeTextItem("Leonardo W. DiCaprio"))![0]
    ).toBe("Leonardo W. DiCaprio");
  });

  it("Email", () => {
    expect(matchEmail(makeTextItem("  hello@open-resume.org  "))![0]).toBe(
      "hello@open-resume.org"
    );
  });

  it("Phone", () => {
    expect(matchPhone(makeTextItem("  (123)456-7890  "))![0]).toBe(
      "(123)456-7890"
    );
  });

  it("Url", () => {
    expect(matchUrl(makeTextItem("  linkedin.com/in/open-resume  "))![0]).toBe(
      "linkedin.com/in/open-resume"
    );
    expect(matchUrl(makeTextItem("hello@open-resume.org"))).toBeFalsy();
  });

  it("GitHub and LinkedIn", () => {
    expect(matchGithub(makeTextItem("Github:Sathwik-N-B"))![0]).toBe(
      "Github:Sathwik-N-B"
    );
    expect(matchLinkedIn(makeTextItem("linkedin.com/in/sathwiknb"))![0]).toBe(
      "linkedin.com/in/sathwiknb"
    );
  });

  it("Splits pipe-delimited text items", () => {
    const [first, second] = splitDelimitedTextItems([
      makeTextItem("Binghamton, NY | +1(607) 595-8747"),
    ]);

    expect(first.text).toBe("Binghamton, NY");
    expect(second.text).toBe("+1(607) 595-8747");
  });
});
