# Deploy notes

See [README.md](README.md) for the full setup, placeholder, and deploy guide.

| Key | Display name | Slash command | Data source key | Bind to |
| --- | --- | --- | --- | --- |
| `workOverlook` | Checklist | `/checklist` | `checklist` | `YOUR_CHECKLIST_DATA_SOURCE_ID` |
| `mediaLibrary` | Continue & Next | `/continue-next` | `media` | `YOUR_MEDIA_DATA_SOURCE_ID` |

Replace the placeholders in `bindings/workOverlook.json` and `bindings/mediaLibrary.json` with your own data source IDs before placing a bound block.

```sh
npm install
npm run check
npm run build
ntn workers customblocks dev
ntn login
ntn workers deploy --name notion-custom-blocks-starter
ntn workers customblocks make --key workOverlook --target <page-url> --bindings @bindings/workOverlook.json --json
ntn workers customblocks make --key mediaLibrary --target <page-url> --bindings @bindings/mediaLibrary.json --json
```
