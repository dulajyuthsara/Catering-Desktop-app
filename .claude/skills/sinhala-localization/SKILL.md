---
name: sinhala-localization
description: Implements and verifies Sinhala and mixed Sinhala-English text entry, storage, search, on-screen rendering, offline font bundling, PDF output and Excel export. Use when a feature stores, finds, displays, prints or exports item or menu names.
---

# Sinhala Localization

## Purpose
Make Sinhala names as reliable as English ones everywhere, with no internet connection.

## When to use
Name fields, search, font setup, PDF templates, exports, or any layout that shows names.

## Scope and responsibilities
In: Unicode handling, bilingual fields, fonts, shaping, search keys, output checks.
Out: translating the interface, which stays English, and Tamil (not requested).

## Relevant requirements
Q17 (English bill; menu items in both languages), SR 4.1 (item names in both), SR 5 (displays and prints correctly), SR 2 (Noto Sans Sinhala bundled).

## Required input
The field or output in question, the strings in `.claude/skills/sinhala-localization/references/test-strings.md`, and the font files with their licence.

## Standards
**Fields.** Separate `name_en` and `name_si`. At least one is required. Display rule, in one shared function: show English first with Sinhala beneath or beside it, and fall back to whichever exists. Never transliterate or machine-translate automatically.

**Storage.** UTF-8 throughout. Normalize input to **NFC** on save, because Sinhala vowel signs such as U+0DDD can also arrive as several code points that look identical but do not match. Trim outer spaces only.

**Preserve the zero-width joiner (U+200D).** Sinhala needs it for conjuncts such as ශ්‍රී. A cleanup step that strips "invisible characters" breaks the word. Remove control characters by explicit list, never by a broad pattern.

**Search.** Keep a derived search key for each language: NFC, joiners U+200D and U+200C removed, spaces collapsed, Latin lower-cased. Build the query the same way and match substrings with escaped `LIKE`. Use the key only for matching and never display it. SQLite's `NOCASE` covers ASCII only, which is enough because Sinhala has no letter case. Default FTS5 tokenizers can split Sinhala at vowel signs, so test before using one.

**Length.** One visible letter can be several code points. Do not cut strings by `length` or `slice`. Use CSS truncation on screen, or `Intl.Segmenter` with `grapheme` in code.

**Fonts.** Bundle Noto Sans Sinhala (Open Font License) in WOFF2 or TTF in the needed weights, with its licence file. Load it by local `@font-face`, and put it after the Latin font in the stack so that each script uses the right one. Never load from a CDN. Do not subset without testing conjuncts.

**Typing.** Staff use Windows Sinhala keyboards (Wijesekara or phonetic) through an input method. Do not act on Enter or shortcuts while `event.isComposing` is true, and do not filter characters during composition.

**PDF.** Wait for `document.fonts.ready` and confirm with `document.fonts.check()` using a Sinhala sample. Chromium shapes the text, so do not swap in a PDF library that draws characters itself. Text copied out of a PDF may be reordered, so judge the look by eye.

**Excel.** ExcelJS writes Unicode. The viewer's font decides the appearance, so set a font Windows has, such as Nirmala UI, on Sinhala cells. If CSV is ever added, write a UTF-8 byte order mark.

## Business rules and invariants
S-01 (offline), F-05 (booking and invoice snapshots store both names).

## Workflow
1. Check input, storage, search, screen, PDF and export for the field. All six, each time.
2. Reuse the shared normalize, search-key and display functions.
3. Run the string tests, then look at the rendered result.
4. Compare the screen and a 300% zoom of the PDF with the expected forms.

## Edge cases
Mixed strings such as "Chicken කරි (Spicy)", a name in one language only, pasted text that is not NFC, legacy non-Unicode fonts (text pasted from old documents in FM fonts arrives as Latin letters: detect it by eye and retype), tall marks clipped by tight line height, and wrapping long names in narrow invoice columns.

## Security considerations
Escape Sinhala text like any other. Reject bidirectional override characters in names, since they can disguise text.

## Testing requirements
Automated: save and reload equality after NFC, search in both languages, composed and decomposed matches, joiner preserved in storage. Visual: screen, PDF and Excel with the test strings on a machine without Sinhala fonts added by hand and with the network off.

## Verification checklist
- [ ] ශ්‍රී is stored with its joiner and found with or without it.
- [ ] No boxes, dotted circles or separated vowel signs.
- [ ] Nothing is clipped above or below the line.
- [ ] The PDF embeds the Sinhala font (check the document's font list).
- [ ] Exported Excel opens with readable Sinhala.
- [ ] A Sinhala reader has looked at the final bill.

## Definition of done
Automated tests pass, rendered output has been inspected, and the UI/UX gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/sinhala-localization/references/test-strings.md`
- `docs/ai/PROJECT_CONTEXT.md` (Q17)

## Expected output
The change, test results, screenshots or PDF samples, and which checks still need a Sinhala reader.
