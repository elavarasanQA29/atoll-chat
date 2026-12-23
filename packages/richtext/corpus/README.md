# Rich text corpus

`expected.json` holds 658 stored message bodies (fixtures, hand-written cases of Lexxy and Trix
markup, attachments, XSS, malformed markup and parser limits, and 400 seeded fuzz cases) with a
recorded reference rendering of each, or the error the reference renderer raised:

| Field | What the reference made of the body | Read by |
|---|---|---|
| `plain_text` | `message.body.to_plain_text` | `src/corpus.test.ts` |
| `mentioned` | `Message::Mentionee#mentioned_users`, as user ids | `src/corpus.test.ts` |
| `filtered` | `TextMessagePresentationFilters.apply(...)` | `src/corpus.test.ts` |
| `presentation` | `MessagesHelper#message_presentation` | `src/corpus.test.ts` |
| `editable` | The `<lexxy-editor>` value for editing it | nothing yet |

The users, rooms and signed ids the bodies refer to are in the same file.

The recording is kept as it was made. To take a newer one, copy it over this one and run
`pnpm --filter @atoll/richtext test`: the corpus test names every case that no longer reads as
recorded, and every case in `src/testing/known-differences.ts` that now does.

It's under the MIT license, which `MIT-LICENSE` copies.
