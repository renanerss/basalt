# The `.cnv` File Format

Basalt stores each canvas in a standalone UTF-8 JSON file using the `.cnv` extension. Files are formatted with 2-space indentation so they remain readable in text editors and diff cleanly in Git.

## Top-Level Structure

```json
{
  "format": "cnv",
  "version": 2,
  "order": ["frame_1", "note_1", "shape_1", "conn_1"],
  "entities": {
    "frame_1": { "...": "..." },
    "note_1": { "...": "..." },
    "shape_1": { "...": "..." },
    "conn_1": { "...": "..." }
  }
}
```

### Invariants

1. `format` is always `"cnv"`.
2. `version` is `1` or `2`:
   - Version `1` documents contain basic `note`, `shape`, `connector`, and `kanban` entities without custom `color`, shape `text`, or `parentId`.
   - Version `2` unlocks `frame`, `image`, `stroke`, `text`, `parentId` frame grouping, semantic `color` keys on notes/shapes, and centered `text` inside shapes. Basalt automatically promotes a v1 document to v2 only when v2 features are used.
3. `order` lists every entity ID in back-to-front draw order without duplicates, and matches the keys of `entities` 1-to-1.
4. Duplicate JSON object keys are rejected during decoding to prevent ambiguous payloads.

## Common Geometry Types

- **`Box`:** `{ "x": number, "y": number, "width": number, "height": number }` in world coordinates (`width > 0`, `height > 0`).
- **`Side`:** `"north" | "east" | "south" | "west"`.
- **`Anchor`:** `{ "itemId": string, "side": Side }` referencing a `note`, `shape`, or `text` entity.
- **`SurfaceColor`:** `"amber" | "teal" | "slate" | "coral" | "lavender" | "sand"`. Surface colors are semantic tokens mapped to high-contrast fills in both Light and Dark themes.

## Entity Kinds

### `note`

```json
{
  "id": "note_1",
  "kind": "note",
  "box": { "x": -120, "y": -80, "width": 200, "height": 140 },
  "text": "Offline-first notes",
  "color": "amber",
  "parentId": "frame_1"
}
```

### `shape`

`shape` can be `"rectangle"` or `"ellipse"`, with optional `color` and centered multiline `text` (v2):

```json
{
  "id": "shape_1",
  "kind": "shape",
  "shape": "rectangle",
  "box": { "x": 160, "y": -60, "width": 190, "height": 90 },
  "color": "teal",
  "text": "SQLite / JSON"
}
```

### `connector`

Connects two distinct `note`, `shape`, or `text` entities:

```json
{
  "id": "conn_1",
  "kind": "connector",
  "start": { "itemId": "note_1", "side": "east" },
  "end": { "itemId": "shape_1", "side": "west" }
}
```

### `kanban`

Embeds a self-contained Kanban board at any coordinate on the canvas:

```json
{
  "id": "kanban_1",
  "kind": "kanban",
  "title": "Sprint Backlog",
  "box": { "x": 0, "y": 120, "width": 680, "height": 420 },
  "content": {
    "columnIds": ["todo", "doing", "done"],
    "columns": {
      "todo": { "id": "todo", "title": "To Do", "cardIds": ["c1"] },
      "doing": { "id": "doing", "title": "In Progress", "cardIds": [] },
      "done": { "id": "done", "title": "Done", "cardIds": [] }
    },
    "cards": {
      "c1": { "id": "c1", "title": "Draft schema", "description": "Validate UTF-8 round-trip." }
    }
  }
}
```

Every card in `cards` must belong to exactly one column in `columnIds`.

### `frame` (v2)

Groups child box entities via `parentId` (up to one level of frame nesting for non-frame children, or nested sub-frames):

```json
{
  "id": "frame_1",
  "kind": "frame",
  "title": "Architecture",
  "box": { "x": -180, "y": -140, "width": 580, "height": 320 }
}
```

### `text` (v2)

Freeform canvas typography supporting `"hand"`, `"sans"`, and `"mono"` font stacks:

```json
{
  "id": "text_1",
  "kind": "text",
  "box": { "x": -120, "y": -190, "width": 320, "height": 38 },
  "text": "System overview",
  "color": "#235b4e",
  "font": "hand",
  "size": "l",
  "fontSize": 28,
  "align": "left",
  "opacity": 100,
  "wrap": false
}
```

### `stroke` (v2)

Freehand ink stroke with points stored relative to `box` (`0 <= x <= box.width`, `0 <= y <= box.height`) and optional stylus `pressure` (`0..1`):

```json
{
  "id": "stroke_1",
  "kind": "stroke",
  "box": { "x": 10, "y": 20, "width": 140, "height": 32 },
  "color": "#c85a48",
  "width": 5,
  "points": [
    { "x": 2, "y": 14, "pressure": 0.45 },
    { "x": 70, "y": 8, "pressure": 0.75 },
    { "x": 138, "y": 16, "pressure": 0.4 }
  ]
}
```

### `image` (v2)

Self-contained embedded raster image (`image/png`, `image/jpeg`, or `image/webp`) encoded in Base64 with a lowercase 64-char hex `sha256` digest:

```json
{
  "id": "img_1",
  "kind": "image",
  "box": { "x": 420, "y": -80, "width": 320, "height": 200 },
  "mime": "image/png",
  "data": "iVBORw0KGgoAAAANSUhEUgAA...",
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
```
