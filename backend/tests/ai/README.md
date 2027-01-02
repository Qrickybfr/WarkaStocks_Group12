# Photo import test set

`npm run eval:ai` reads every photo in `photos/` with the real Gemini API, compares the rows with the paper, and writes a report to `docs/ai-eval/`. A release needs at least 20 photos and 90% of rows correct.

For each photo add two files with the same name:

- `photos/list-01.jpg`: the photo (jpg, png or webp).
- `photos/list-01.json`: what is really on the paper, typed by a person who did not look at the import result.

```json
[
  { "name": "Samsung A15", "quantity": 12, "costPrice": "9500.00" },
  { "name": "USB-C cable", "quantity": 40, "unit": "pcs" }
]
```

`name` and `quantity` are required. `unit`, `costPrice` and `sellingPrice` are checked only when you give them.

This repository is public. Use lists written for the test, or cover customer names, phone numbers and anything the shop wants to keep private. Mix handwritten and printed lists, English and Amharic, and good and bad light.
