import type {
  ResumeSectionToLines,
  TextItem,
  FeatureSet,
} from "lib/parse-resume-from-pdf/types";
import { getSectionLinesByKeywords } from "lib/parse-resume-from-pdf/extract-resume-from-sections/lib/get-section-lines";
import {
  isBold,
  hasNumber,
  hasComma,
  hasLetter,
  hasLetterAndIsAllUpperCase,
} from "lib/parse-resume-from-pdf/extract-resume-from-sections/lib/common-features";
import { getTextWithHighestFeatureScore } from "lib/parse-resume-from-pdf/extract-resume-from-sections/lib/feature-scoring-system";
import { splitDelimitedTextItems } from "lib/parse-resume-from-pdf/extract-resume-from-sections/lib/split-delimited-text-items";

const ADDRESS_SUFFIXES =
  "Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Parkway|Pkwy|Place|Pl|Terrace|Ter|Circle|Cir";
const STREET_ADDRESS_PATTERN = new RegExp(
  `\\b\\d{1,6}\\s+[A-Za-z0-9.#'/-]+(?:\\s+[A-Za-z0-9.#'/-]+)*\\s+(?:${ADDRESS_SUFFIXES})\\b(?:,?\\s*[A-Za-z\\s.'-]+)?(?:,?\\s*[A-Z]{2}\\s*\\d{5}(?:-\\d{4})?)?`,
  "i"
);
const CITY_STATE_ZIP_PATTERN = /[A-Z][a-zA-Z\s.'-]+,\s*[A-Z]{2}(?:\s*\d{5}(?:-\d{4})?)?/;
const hasAt = (item: TextItem) => item.text.includes("@");
export const matchGithub = (item: TextItem) =>
  item.text.match(/github(?:\.com)?[:/\s-]*\S+/i);
export const matchLinkedIn = (item: TextItem) =>
  item.text.match(/linkedin(?:\.com)?[:/\s-]*\S+/i);
const GITHUB_FEATURE_SETS: FeatureSet[] = [
  [matchGithub, 4, true],
  [hasAt, -4],
  [hasComma, -2],
];
const LINKEDIN_FEATURE_SETS: FeatureSet[] = [
  [matchLinkedIn, 4, true],
  [hasAt, -4],
  [hasComma, -2],
];

const normalizeSpaces = (value: string) => value.replace(/\s+/g, " ").trim();

const extractNameParts = (name: string) => {
  const tokens = normalizeSpaces(name)
    .split(" ")
    .filter(Boolean)
    .map((token) => token.replace(/[.,]$/g, ""));
  const suffixes = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);
  const firstName = tokens[0] ?? "";
  const lastName =
    [...tokens]
      .reverse()
      .find((token) => !suffixes.has(token.toLowerCase()))
      ?.trim() ?? "";
  return { firstName, lastName };
};

const extractAddress = (lines: TextItem[][], location: string) => {
  const lineTexts = lines
    .map((line) => normalizeSpaces(line.map((item) => item.text).join(" ")))
    .filter(
      (lineText) => Boolean(lineText) && !/github|linkedin|@/i.test(lineText)
    );

  const streetAddress = lineTexts.find((text) => STREET_ADDRESS_PATTERN.test(text));
  const cityStateZip =
    lineTexts.find((text) => CITY_STATE_ZIP_PATTERN.test(text)) || location;

  return [streetAddress, cityStateZip]
    .filter((value, index, array) => Boolean(value) && array.indexOf(value) === index)
    .join(streetAddress && cityStateZip ? ", " : "");
};

// Name
export const matchOnlyLetterSpaceOrPeriod = (item: TextItem) =>
  item.text.match(/^[a-zA-Z\s\.]+$/);

// Email
// Simple email regex: xxx@xxx.xxx (xxx = anything not space)
export const matchEmail = (item: TextItem) => item.text.match(/\S+@\S+\.\S+/);

// Phone
// Simple phone regex that matches (xxx)-xxx-xxxx where () and - are optional, - can also be space
export const matchPhone = (item: TextItem) =>
  item.text.match(/\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}/);
const hasParenthesis = (item: TextItem) => /\([0-9]+\)/.test(item.text);

// Location
// Simple location regex that matches "<City>, <ST>"
export const matchCityAndState = (item: TextItem) =>
  item.text.match(/[A-Z][a-zA-Z\s]+, [A-Z]{2}/);

// Url
// Simple url regex that matches "xxx.xxx/xxx" (xxx = anything not space)
export const matchUrl = (item: TextItem) => item.text.match(/\S+\.[a-z]+\/\S+/);
// Match https://xxx.xxx where s is optional
const matchUrlHttpFallback = (item: TextItem) =>
  item.text.match(/https?:\/\/\S+\.\S+/);
// Match www.xxx.xxx
const matchUrlWwwFallback = (item: TextItem) =>
  item.text.match(/www\.\S+\.\S+/);
const hasSlash = (item: TextItem) => item.text.includes("/");

// Summary
const has4OrMoreWords = (item: TextItem) => item.text.split(" ").length >= 4;

/**
 *              Unique Attribute
 * Name         Bold or Has all uppercase letter
 * Email        Has @
 * Phone        Has ()
 * Location     Has ,    (overlap with summary)
 * Url          Has slash
 * Summary      Has 4 or more words
 */

/**
 * Name -> contains only letters/space/period, e.g. Leonardo W. DiCaprio
 *         (it isn't common to include middle initial in resume)
 *      -> is bolded or has all letters as uppercase
 */
const NAME_FEATURE_SETS: FeatureSet[] = [
  [matchOnlyLetterSpaceOrPeriod, 3, true],
  [isBold, 2],
  [hasLetterAndIsAllUpperCase, 2],
  // Match against other unique attributes
  [hasAt, -4], // Email
  [hasNumber, -4], // Phone
  [hasParenthesis, -4], // Phone
  [hasComma, -4], // Location
  [hasSlash, -4], // Url
  [has4OrMoreWords, -2], // Summary
];

// Email -> match email regex xxx@xxx.xxx
const EMAIL_FEATURE_SETS: FeatureSet[] = [
  [matchEmail, 4, true],
  [isBold, -1], // Name
  [hasLetterAndIsAllUpperCase, -1], // Name
  [hasParenthesis, -4], // Phone
  [hasComma, -4], // Location
  [hasSlash, -4], // Url
  [has4OrMoreWords, -4], // Summary
];

// Phone -> match phone regex (xxx)-xxx-xxxx
const PHONE_FEATURE_SETS: FeatureSet[] = [
  [matchPhone, 4, true],
  [hasLetter, -4], // Name, Email, Location, Url, Summary
];

// Location -> match location regex <City>, <ST>
const LOCATION_FEATURE_SETS: FeatureSet[] = [
  [matchCityAndState, 4, true],
  [isBold, -1], // Name
  [hasAt, -4], // Email
  [hasParenthesis, -3], // Phone
  [hasSlash, -4], // Url
];

// URL -> match url regex xxx.xxx/xxx
const URL_FEATURE_SETS: FeatureSet[] = [
  [matchUrl, 4, true],
  [matchUrlHttpFallback, 3, true],
  [matchUrlWwwFallback, 3, true],
  [isBold, -1], // Name
  [hasAt, -4], // Email
  [hasParenthesis, -3], // Phone
  [hasComma, -4], // Location
  [has4OrMoreWords, -4], // Summary
];

// Summary -> has 4 or more words
const SUMMARY_FEATURE_SETS: FeatureSet[] = [
  [has4OrMoreWords, 4],
  [isBold, -1], // Name
  [hasAt, -4], // Email
  [hasParenthesis, -3], // Phone
  [matchCityAndState, -4, false], // Location
];

export const extractProfile = (sections: ResumeSectionToLines) => {
  const lines = sections.profile || [];
  const textItems = splitDelimitedTextItems(lines.flat());

  const [name, nameScores] = getTextWithHighestFeatureScore(
    textItems,
    NAME_FEATURE_SETS
  );
  const [email, emailScores] = getTextWithHighestFeatureScore(
    textItems,
    EMAIL_FEATURE_SETS
  );
  const [phone, phoneScores] = getTextWithHighestFeatureScore(
    textItems,
    PHONE_FEATURE_SETS
  );
  const [location, locationScores] = getTextWithHighestFeatureScore(
    textItems,
    LOCATION_FEATURE_SETS
  );
  const [url, urlScores] = getTextWithHighestFeatureScore(
    textItems,
    URL_FEATURE_SETS
  );
  const [github, githubScores] = getTextWithHighestFeatureScore(
    textItems,
    GITHUB_FEATURE_SETS,
    true,
    true
  );
  const [linkedin, linkedinScores] = getTextWithHighestFeatureScore(
    textItems,
    LINKEDIN_FEATURE_SETS,
    true,
    true
  );
  const [summary, summaryScores] = getTextWithHighestFeatureScore(
    textItems,
    SUMMARY_FEATURE_SETS,
    undefined,
    true
  );

  const summaryLines = getSectionLinesByKeywords(sections, ["summary"]);
  const summarySection = summaryLines
    .flat()
    .map((textItem) => textItem.text)
    .join(" ");
  const objectiveLines = getSectionLinesByKeywords(sections, ["objective"]);
  const objectiveSection = objectiveLines
    .flat()
    .map((textItem) => textItem.text)
    .join(" ");

  const { firstName, lastName } = extractNameParts(name);
  const address = extractAddress(lines, location);

  return {
    profile: {
      name,
      firstName,
      lastName,
      address,
      github,
      linkedin,
      email,
      phone,
      location,
      url,
      // Dedicated section takes higher precedence over profile summary
      summary: summarySection || objectiveSection || summary,
    },
    // For debugging
    profileScores: {
      name: nameScores,
      email: emailScores,
      phone: phoneScores,
      location: locationScores,
      url: urlScores,
      github: githubScores,
      linkedin: linkedinScores,
      summary: summaryScores,
    },
  };
};
