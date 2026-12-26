import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

// Checklist block. Bind the "checklist" data source to your own database (see README).
worker.customBlock("workOverlook", {
  path: "./blocks/work-overlook",
  command: "npx vite build",
  output: "dist",
  name: "Checklist",
  description:
    "Mobile-first checklist grouped by date. Hides items marked Doesn't apply, strikes through every field of Done items, and lets you toggle Done right from the card.",
  icon: { type: "emoji", emoji: "✅" },
  slashCommand: "checklist",
  version: 1,
  dataSources: {
    checklist: {
      name: "Checklist",
      description: "Checklist rows with Date, Done and Doesn't apply.",
      icon: { type: "emoji", emoji: "✅" },
      properties: {
        item: { name: "Item", type: "title" },
        date: { name: "Date", type: "date" },
        when: { name: "When", type: "rich_text" },
        done: { name: "Done", type: "checkbox" },
        doesntApply: { name: "Doesn't apply", type: "checkbox" },
        kind: { name: "Kind", type: "select" },
        filterGroup: { name: "Filter group", type: "select" },
        order: { name: "Order", type: "number" },
      },
    },
  },
  pages: {},
  grants: [
    { action: "page.read", resource: "data_source:checklist" },
    { action: "page.update", resource: "data_source:checklist" },
  ],
})

// Media Library "Continue & Next" block. Bind the "media" data source to your own database (see README).
worker.customBlock("mediaLibrary", {
  path: "./blocks/media-library",
  command: "npx vite build",
  output: "dist",
  name: "Continue & Next",
  description:
    "Mobile-first cards for Media Library titles marked Continue or Next, with My Place vs Media Place, a behind indicator, tag/type filters, and quick progress and status updates.",
  icon: { type: "emoji", emoji: "📚" },
  slashCommand: "continue-next",
  version: 1,
  dataSources: {
    media: {
      name: "Media Library",
      description: "Media tracker rows with My Status, My Place, Media Place, Media Type and Tags.",
      icon: { type: "emoji", emoji: "🔖" },
      properties: {
        name: { name: "Name", type: "title" },
        mediaType: { name: "Media Type", type: "multi_select" },
        myStatus: { name: "My Status", type: "status" },
        mediaStatus: { name: "Media Status", type: "status" },
        myPlace: { name: "My Place", type: "rich_text" },
        mediaPlace: { name: "Media Place", type: "rich_text" },
        tags: { name: "Tags", type: "multi_select" },
        note: { name: "Note", type: "rich_text" },
        rating: { name: "Rating", type: "select" },
      },
    },
  },
  pages: {},
  grants: [
    { action: "page.read", resource: "data_source:media" },
    { action: "page.update", resource: "data_source:media" },
  ],
})
