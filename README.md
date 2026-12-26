# Notion Custom Blocks Starter

Two mobile-first React blocks for [Notion Custom Blocks](https://developers.notion.com/):

![Notion Custom Blocks preview](assets/preview.png)

1. **Continue & Next** (`mediaLibrary`) — a media tracker that shows titles marked **Continue** or **Next**, compares your progress (**My Place**) with the latest available point (**Media Place**), flags titles you are behind on, and lets you filter by type or tag and update progress or status from the card.
2. **Checklist** (`workOverlook`) — a date-grouped interactive checklist. Items marked **Doesn't apply** are hidden, **Done** items are struck through, and you can toggle Done directly on the card. Optional **Filter group** chips narrow the list.

Both blocks read and update a Notion data source. Sample rows for local preview live in `data/`.

## Progress parser (`place.ts`)

`blocks/media-library/src/place.ts` parses free-text progress so the media block can compare places and offer a one-tap **+1**. It understands formats such as:

- `C25`, `C9.1`, `C39/52`
- `E12`, `S2E12`
- `V7P1C1`, `E1 | V2C1`
- `C1|P14` (chapter and page)
- `Part 2: ‘The Long Road’`
- `P88`, `Epilogue`

A bare `P` next to a chapter is treated as a page. `+1` advances the last chapter or episode number and leaves the surrounding text in place. A `Part N: Title` value is not bumped, because the title would no longer match the new part.

## Prerequisites

- Node.js 22+ and npm 10+
- The [Notion CLI (`ntn`)](https://developers.notion.com/cli/get-started/installation)
- A Notion workspace with custom blocks available

## Setup

```sh
npm install
npm run check   # TypeScript for the worker and both frontends
npm run build   # compile the worker and build both block frontends
```

## Local preview

No login is required. The dev shell uses the sample rows in `data/worker_media.json` and `data/worker_checklist.json`.

```sh
ntn workers customblocks dev
```

Open the URL printed by the command and switch blocks in the dev-shell toolbar.

## Configure your data sources

The binding files ship with placeholders, not real Notion IDs:

| File | Data source key | Placeholder |
| --- | --- | --- |
| `bindings/mediaLibrary.json` | `media` | `YOUR_MEDIA_DATA_SOURCE_ID` |
| `bindings/workOverlook.json` | `checklist` | `YOUR_CHECKLIST_DATA_SOURCE_ID` |

Replace each placeholder with the data source ID of the database you want the block to use. In Notion, open the database, copy its link, and use the data source ID (the collection ID), not a page ID. Keep the `key` values `media` and `checklist`; they must match the keys declared in `src/index.ts`.

Expected properties (names must match exactly, including spaces and capitalization):

**Media (`media`)**

| Property | Type |
| --- | --- |
| Name | title |
| Media Type | multi-select |
| My Status | status (Later, Check, Continue, Next, Completed, Dropped) |
| Media Status | status |
| My Place | rich text |
| Media Place | rich text |
| Tags | multi-select |
| Note | rich text |
| Rating | select |

**Checklist (`checklist`)**

| Property | Type |
| --- | --- |
| Item | title |
| Date | date |
| When | rich text |
| Done | checkbox |
| Doesn't apply | checkbox |
| Kind | select |
| Filter group | select |
| Order | number |

## Deploy and place

```sh
ntn login
ntn workers deploy --name notion-custom-blocks-starter
```

Later deploys can use `ntn workers deploy`.

Place a block on a page, bound to your database:

```sh
ntn workers customblocks make --key mediaLibrary --target <page-url> --bindings @bindings/mediaLibrary.json --json
ntn workers customblocks make --key workOverlook --target <page-url> --bindings @bindings/workOverlook.json --json
```

Omit `--target` and `--bindings` to create a private custom page instead.

If `--bindings` does not map columns by name, map them in the block settings under **Data access**. Declared property names match the Notion column names above.

A **Custom view** tab on a database is added from the Notion UI (database → add view → Custom view), not by `make`.

Slash commands: `/continue-next` and `/checklist`.

## Project layout

```
src/index.ts                 Worker declarations for both blocks
blocks/media-library/        Continue & Next frontend, including place.ts
blocks/work-overlook/        Checklist frontend
shared/                      Property helpers, shared UI, theme
bindings/                    Data-source binding files (placeholders)
data/                        Sample rows for the local dev shell
```

The checklist block key and folder are still named `workOverlook` / `work-overlook`. The displayed name is **Checklist**.

## Credits

This project is built on Notion's official Custom Blocks template and the `@notionhq/custom-blocks` and `@notionhq/workers` SDKs. Notion and those packages belong to Notion. This repository adds the two blocks above and is not an official Notion project.

## License

MIT. See [LICENSE](LICENSE).
