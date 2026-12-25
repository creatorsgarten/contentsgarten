---
'@contentsgarten/markdown': patch
---

Updated the Markdown parser (micromark 4) and the HTML processor (rehype 13). The HTML stays the same, with one exception: in a paragraph, a `\` on a line of its own is now a line break when the next line starts with a number like `5)`. Before, it was shown as text and the next line started a list.
