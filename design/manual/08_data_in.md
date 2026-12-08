# Bringing data in
<!-- role: node engineer; id: data-in; app: shell -->

**In one line:** whatever you already have (a formula, a number with its unit, a range, a table from a spreadsheet, a CSV from your own tool, a datasheet, a customer's case) is taken as it is, checked before it is taken, and taken as one change you can undo.

## Say it simply

You hand the application what you have, the way you would hand it to a colleague: a page of a book, a number with its unit, a spreadsheet. It reads it, says what it understood, and asks only for what it cannot know, such as the unit of each input.

**Where the story lies:** a colleague would guess a missing unit from context. The application never guesses: a number in a unit of another kind, or a table with a column it does not know, is refused by name.

## Where it is

Open a node that is yours (Node, *Write this node*). Under the steps is **Bring data in**. A customer's case is brought in under **System**, *A customer's case*.

## What you have, and what it becomes

| you have | you do | it becomes |
|---|---|---|
| a formula in a paper, a book or your notes | type it as written: `y = a * x^2 + b` | the method: its inputs found, each unit asked, the equation drawn, the pseudocode written and checked |
| a single number with a source | type it with its unit: `550 km; Wertz 1978, p. 41` | the stated value, converted to the node's unit, with its source |
| a number you are unsure of | type a range or a spread: `2e-13 to 9e-12`, `0.8 ± 10%` | an open value with its range, as the node's bounds |
| a table of figures from a datasheet or a catalogue | paste it under **A lookup table**: a header row, a units row, one row per item, the key column first (a part's name), with its source and where in it | a lookup table kept in the node's content, each figure converted to SI with its unit, its source beside it; a figure without its unit, a key given twice or a cell that is not a number is refused by name |
| a worked example in the source | paste its numbers under headings named as the method's inputs and answer | test vectors marked as from that source, in SI |
| results from your own MATLAB, Python or spreadsheet | drop the CSV, choose *results from my own tool* | test vectors marked as from your tool, and the node's results table |
| the script that made them | drop the file beside the node | kept in the node's file as the record |
| a PDF, a picture, a datasheet | drop it beside the node | the node's source, listed on its page |
| something close to what you need | *Start from it* (a similar node), or *Start the method from its ports* | a copy of its method, ports and explanation in the fields still empty, ready to change |
| a customer's requirements | the case CSV in the fixed format | a case in the drive's `cases/` folder, joining today's design when it is next built |

## A worked example

A fit from your notes: type `y = a * x^2 + b`. The application draws it, says it reads a, x and b, and asks each unit: say `N/m^2`, `m` and `N`. With the answer in newtons the units agree, and *Make it the method* writes it. Had the answer been in newton metres, it would say the units do not agree, by a length.

Then paste the book's example, with a units row:

| rho | v | Cd | A | d | T |
|---|---|---|---|---|---|
| kg/m^3 | km/s | 1 | cm^2 | mm | uN m |
| 1e-12 | 7.6 | 2.2 | 300 | 50 | 0.095304 |

Give its source and page and a tolerance; each number is converted to SI and the method is tried on it at once: *Test vector v1 expects 9.5304e-8 N m and the method gives 9.5304e-8 N m: it agrees.*

## Units, as people write them

`km`, `mN m s`, `mN·m·s`, `A m²`, `deg`, `arcsec`, `kW`, `%`, `d` (days) are all read. A unit of another kind is refused: `550 km` for a node in seconds is *a length, and this node answers in Second (s), a time*. Money, decibels and information are not converted: type them in the node's own unit.

## A customer's case CSV

The fixed format is `section,key,label,unit,value,lo,hi,level,note`, every key of the design's case format once and in its order. The application names each problem by line and key: a key missing, unknown or given twice; a label or a unit that differs (a value in another unit is refused, never converted); lo without hi; a low end above the high end; a case id that is already taken (a case once written is never rewritten). A blank value is never guessed. An Excel file is read once a reader for it is vetted into the application; until then, save it as CSV.
