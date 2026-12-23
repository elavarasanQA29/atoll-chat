// Atoll's rich text: message bodies as an Action Text pipeline reads them, checked against the recorded
// renderings in corpus/. This entry point parses with parse5, for the Worker; browsers
// import "@atoll/richtext/dom".

import { withParser } from "./body";
import { parseHtml } from "./parse";

export * from "./shared";
export { parseHtml };

export const { prepareBody, plainText, mentionedUsers, userIdsIn, mentionsIn, roomIdsIn, writtenBody, editableBody, specialMentionsAsText, autoLink, displayBody, hasPreview } =
  withParser(parseHtml);
