# Editor test bench

A document that exercises the editor's preview features, one section each.
The bench page has buttons for the ones only reachable through the API.

## Toolbar

- **Color scheme** (monitor, sun or moon icon): Light, Dark or System. System
  follows the operating system's setting live. Switching keeps the preview in
  place: nothing moves, and the diagrams below are redrawn in the new colors.
  Tick **System follows a host theme** on the bench: System becomes "Host
  theme" with a palette icon and follows the dark/light list beside it, as
  it follows the VS Code theme in the extension.
- **Page width** (page icon, between zoom and color scheme): Narrow, Default,
  Wide or Full Width, labeled with the pixel width each gives at the current
  zoom. Hidden in edit layout.
- **Outline** (table-of-contents icon): each click goes to the next of outline
  on the left, on the right, hidden. The icon shows the side the outline is on
  (a page with a column on that side); the tooltip says what the next click
  does. The panel slides out, the document glides over, and the panel slides
  in on its new side; with the system's reduced motion on, it's instant.
  Clicking quickly several times ends on the right state. The log shows
  `onOutlinePositionChanged` and `onOutlineVisibilityChanged`.

## Task lists

- [x] Completed task (checked, greyed: the preview is read-only)
- [ ] Open task
- [ ] Parent task
  - [x] Completed subtask
  - [ ] Open subtask
- A plain bullet in the same list (keeps its bullet)

## Horizontal rules

Three styles below should show as three separate thin lines:

***

---

___

## Footnotes

Here is a statement with a footnote.[^1] And another one.[^note] The first again.[^1]

This reference has no definition, so it stays as text: [^missing].

Click a superscript number to jump down, then the ↩ to come back.

[^1]: The first footnote.
[^note]: A named footnote with **formatting** and a [link](https://mdzip.org).

## Copying

Right-click the preview. With text selected, **Copy** offers Plain Text,
Formatted Text and HTML; **Copy All** offers the same for the whole document,
plus Markdown. Each item has a hover tip. **Select All** (Ctrl+A) selects the
rendered document; Ctrl+C then copies all of it as Formatted Text. Ctrl+C on any
other selection copies just that, as Formatted Text.

Paste into Notepad and Word to compare. Formatted Text embeds the image below,
so it shows in Word; HTML keeps its path, `images/sample.png`. Neither has a
`blob:` URL, and plain text never includes a diagram's stylesheet.

![Sample image](images/sample.png)

```js
// Code block: its header (language, Copy button) is never copied.
const answer = 42;
```

## Diagrams

On Mermaid 12, ER diagrams and flowcharts use the ELK layout: right-angle lines.

```mermaid
erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ LINE_ITEM : contains
  PRODUCT ||--o{ LINE_ITEM : "ordered in"
  CUSTOMER }|..|{ DELIVERY_ADDRESS : uses
```

This one declares `layout: dagre` itself, so it keeps curved lines:

```mermaid
---
config:
  layout: dagre
---
erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ LINE_ITEM : contains
  PRODUCT ||--o{ LINE_ITEM : "ordered in"
```

```mermaid
flowchart LR
  A[Start] --> B{Choice}
  B -->|yes| C[Done]
  B -->|no| A
```

## Math: $e^{i\pi} + 1 = 0$

LaTeX formulas, drawn with KaTeX. In the outline, this heading shows its TeX.
In text: the roots of $ax^2 + bx + c = 0$ are $x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$, for $a, b, c \in \mathbb{R}$. *Emphasis around $a*b$ and $x_1$ works.*

A `$$` block, on several lines and on one:

$$
\begin{aligned}
\nabla \cdot \mathbf{E} &= \frac{\rho}{\varepsilon_0} \\
\oint_{\partial S} \mathbf{B} \cdot d\boldsymbol{\ell} &= \mu_0 \iint_S \mathbf{J} \cdot d\mathbf{S}
\end{aligned}
$$

$$\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6} \tag{1}$$

A `math` code block:

```math
\begin{pmatrix} a & b \\ c & d \end{pmatrix}^{-1}
= \boxed{\frac{1}{ad - bc} \begin{pmatrix} d & -b \\ -c & a \end{pmatrix}}
```

One wider than the page scrolls by itself:

$$1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11 + 12 + 13 + 14 + 15 + 16 + 17 + 18 + 19 + 20 + 21 + 22 + 23 + 24 + 25 + 26 + 27 + 28 + 29 + 30 + 31 + 32 + 33 + 34 + 35 = 630$$

So does a wide one in text, ($\frac{\text{a fraction with words in it that go on and on, well past the edge of the page}}{\text{something shorter}}$), and the page doesn't.

At any width of the preview, no line starts with the punctuation of a formula: ($a + b$), "$x_1$", $x^2 + y^2 = z^2$; $e^x$. A long one still breaks at its operators: ($a_1 + a_2 + a_3 + a_4 + a_5 + a_6 + a_7 + a_8 + a_9 + a_{10} + a_{11} + a_{12} + a_{13} + a_{14} + a_{15} + a_{16} + a_{17} + a_{18} = S$).

Still text: it costs $5 and $10 (US$15), `$HOME`, $HOME/$USER, and \$x\$.

Mistakes show their source and the reason: $\nope{x}$, and

$$
\frac{a}{b
$$

Copy this section as plain text or HTML: each formula is copied as its TeX,
such as `$x_1$`.

## Links in SVG diagrams

An SVG with links is shown inline, so its links can be clicked (an SVG image is
a flat picture). Click each box: **Chapter** opens `docs/chapter.md`, **Deep
section** opens it at that heading, **#toolbar** scrolls to the Toolbar section,
and **mdzip.org** opens the website in a new tab. Each click is in the log. The
diagram should sit on the right with this text beside it, like any
`align="right"` image.

<img src="images/links.svg" alt="Test diagram: chapter, deep section, toolbar and mdzip.org links" width="420" align="right">

For the full set (draw.io's real Project diagram, an SVG without links and a
hostile SVG that must never show an alert), choose
`TestFiles/svg-links-test.mdz` with **Choose File**.

## draw.io diagrams

The preview can't draw a raw `.drawio` file yet, so an image pointing at one
shows a card instead of a broken image: the diagram's alt text, its path, why
it isn't drawn and how to show it (save it as a `.drawio.svg`). The bench's
host file action appears on the card as a **Log This File (bench)** button;
clicking it logs `diagrams/flow.drawio`. Under it, the card says the same
action is on the file's right-click menu in the contents pane. Copying this section as HTML gives an
`<img>` again, without the card's text.

![How an agent and the editor share an archive](diagrams/flow.drawio)

## Empty table rows

The blank rows of a form or revision log are a full line tall, as in Word,
not thin strips. Copying the table doesn't copy anything into the empty cells.

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-01 | First issue |
| | | |
| | | |

## Files the preview can't show

Open `files/sample.zip` in the contents pane. Instead of "Binary file preview
unavailable" it shows a card: the file's name, "ZIP archive" and its path, then
the bench's **Log This File (bench)** button, **Extract…** (or **Download**)
and **Replace…**, each with a line saying what it does.

## Video

An image reference to a video file (`![alt](media/clock.mp4)`) is a player. It loads from the archive when it scrolls near, never from the bench's server. The film shows its own time in the corner. Under it is the bench's host file action, **Log This File (bench)**, which logs `media/clock.mp4`.

![A test pattern with a running clock](media/clock.mp4)

Timestamp links play the film from that point in the player above, not as a separate file:

- [From 0:03](media/clock.mp4#t=3)
- [From 0:00:05](media/clock.mp4#t=0:00:05)
- [Where it is now](media/clock.mp4)

This one is a ProRes `.mov`, which browsers can't play. It shows a card saying so, with the file action, instead of a broken player:

![A ProRes clip](media/prores.mov)

Copying this section as HTML gives `<video src="media/clock.mp4">`, without the buttons or the card.

## Deep link into another file

[Chapter, deep section](docs/chapter.md#deep-section) opens the chapter and
lands on its "Deep section" heading, with a little space above it. The bench's
**openPath** button does the same through the API.
