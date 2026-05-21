import type { TextItems } from "lib/parse-resume-from-pdf/types";

const DELIMITER_PATTERN = /\s*\|\s*/;

export const splitDelimitedTextItems = (textItems: TextItems): TextItems => {
  const splitTextItems: TextItems = [];

  for (const item of textItems) {
    if (!item.text.includes("|")) {
      splitTextItems.push(item);
      continue;
    }

    for (const text of item.text.split(DELIMITER_PATTERN)) {
      const trimmedText = text.trim();
      if (!trimmedText) continue;
      splitTextItems.push({ ...item, text: trimmedText });
    }
  }

  return splitTextItems;
};