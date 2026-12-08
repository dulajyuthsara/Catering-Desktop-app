# Sinhala Test Strings

Use as synthetic fixtures. They are for testing and are not the client's menu. Ask a Sinhala reader to confirm the spelling before any of them appears in training material.

## Names

| ID | Sinhala | English | Exercises |
|---|---|---|---|
| SI-01 | බත් | Rice | Vowel killer (hal kirima) |
| SI-02 | කිරිබත් | Milk rice | Vowel sign above |
| SI-03 | පරිප්පු | Dhal | Doubled consonant, sign below |
| SI-04 | පොල් සම්බෝල | Coconut sambol | Vowels that surround the consonant (U+0DDC, U+0DDD) |
| SI-05 | කුකුල් මස් කරිය | Chicken curry | Signs below, several words |
| SI-06 | ෆ්‍රයිඩ් රයිස් | Fried rice | Conjunct with joiner (U+0DCA U+200D U+0DBB) |
| SI-07 | ශ්‍රී ලංකා | Sri Lanka | Conjunct with joiner, and anusvara |
| SI-08 | කෝප්ප | Cups | U+0DDD, which has a decomposed form |
| SI-09 | පිඟන් | Plates | Prenasalized consonant |
| SI-10 | බුෆේ සෙට් | Buffet set | Vowel sign before the consonant |
| SI-11 | Chicken කරි (Spicy) 250g | - | Mixed scripts, digits, punctuation |
| SI-12 | කුකුල් මස් කරිය, පරිප්පු, පොල් සම්බෝල සහ කිරිබත් සමඟ විශේෂ උත්සව ආහාර වේල | - | Long name for wrapping |

## Normalization pairs

These must be stored identically and must match each other in search:

| Composed | Decomposed |
|---|---|
| U+0DDD | U+0DD9 U+0DCF U+0DCA |
| U+0DDC | U+0DD9 U+0DCF |
| U+0DDA | U+0DD9 U+0DCA |

Write fixtures with escapes such as `'කෝප්ප'` (SI-08), so that an editor or formatter cannot change them unnoticed. SI-07 begins `'ශ්‍රී'`.

## Checks

| Area | Steps | Pass |
|---|---|---|
| Storage | Save SI-01 to SI-12, restart, reload | Equal to the NFC input; U+200D still present in SI-06 and SI-07 |
| Search | Search for part of SI-05; SI-07 without its joiner; SI-08 decomposed; "chicken" for SI-11 | Each finds the right item |
| Typing | Enter SI-04 with a Windows Sinhala keyboard and press Enter during composition | The form is not submitted early |
| Screen | Show all in a table, a picker and a dialog at 100% and 125% | No boxes, dotted circles or clipping |
| Truncation | Show SI-12 in a narrow column | Cut between whole letters, with the full name available |
| PDF | Put all on one invoice and view at 300% | Matches the screen; Noto Sans Sinhala is embedded |
| Print | Print that invoice | Legible at the table's font size |
| Excel | Export and open in Excel | Readable, with no question marks |
| Backup | Back up, restore, reload | Equal strings |
| Offline | Repeat Screen and PDF with the network off | Same result |

## What broken output looks like

- **Boxes:** the font is missing or was not loaded before rendering.
- **Dotted circle beside a vowel sign:** the order of characters is damaged, or a string was cut inside a letter.
- **ශ් and රී shown as two separate letters in SI-07:** the joiner was removed.
- **Question marks:** text passed through a non-UTF-8 encoding. The original is lost, so find the cause and do not try to repair the data.
