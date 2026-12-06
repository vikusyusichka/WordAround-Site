# Describe Picture: send what the photo shows

> **Status 2026-12-06: the site is ready, the Worker is not changed yet.** Until it is, Describe
> Picture feedback judges only the language and says so on the result ("Whether your description
> matches the photo was not checked").

**Problem (QA round 7).** The feedback AI never sees the photo: the Worker's prompt proxy takes
text only, and `/api/describe-picture/random-image` returns just `id`, `imageURL`, `authorName`,
`authorURL`. So a fluent description of a different picture (a family in a supermarket under a
photo of mountains) scored 85% and was praised as a good description of the picture.

**Fix.** Unsplash already describes every photo (`alt_description`, and sometimes the
photographer's `description`). The Worker passes both on; the site gives them to the feedback
prompt, which then reports `onTask`, and an answer about another scene is capped at 40%.

Checked on 2026-12-06 against the real AI with a description given by hand: a supermarket
description under "snow covered mountain under blue sky" got 40% and "The answer does not
describe the photo of the snow-covered mountain…"; a description of the mountains kept 85%.

## The change (iOS repo, `cloudflare/wordaround-gemini-proxy/src/index.js`)

In `handleDescribePictureRandomImage`, before the final `return`:

```js
  const altDescription =
    typeof photo?.alt_description === "string" ? photo.alt_description.trim() : "";
  const description =
    typeof photo?.description === "string" ? photo.description.trim() : "";
```

and add the two fields to the response:

```js
    JSON.stringify({ id, imageURL, authorName, authorURL, altDescription, description }),
```

Nothing else. The iOS app decodes this response with `Codable`, which ignores keys it does not
know, so it keeps working unchanged. The site reads `altDescription` and `description`
(`src/lib/describePicture.ts`); either may be empty.

## Check after deploying

Open Describe Picture on the site and look at the `random-image` response in the browser's
network tab: it should now carry `altDescription`. Then describe something else entirely and
press End: the result should open with "Not about the task" and at most 40%.
