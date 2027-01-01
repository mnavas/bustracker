"""Makes the English copy of a Spanish page: every text and every alt, label or description is
looked up in a list of pairs, so the two pages can't drift apart. A text without a pair stops the build."""
import html
import re

ATTRS = ("alt", "aria-label", "placeholder", "content", "data-copied", "title")
SKIP = re.compile(r"(<style.*?</style>|<script.*?</script>|<!--.*?-->|<code>.*?</code>)", re.S)
TAG = re.compile(r"(<[^>]+>)")


def english(page, pairs, rules=(), keep=()):
    """pairs: {Spanish: English}. rules: [(regex, replacement)] for texts with a number or a name in them.
    keep: texts that stay as they are. Returns the page and the texts nobody translated."""
    missing = []

    def say(text):
        core = re.sub(r"\s+", " ", html.unescape(text)).strip()
        if not re.search(r"[^\W\d_]", core) or core in keep:
            return text
        new = pairs.get(core)
        for pattern, to in rules if new is None else ():
            if re.fullmatch(pattern, core):
                new = re.sub(pattern, to, core)
                break
        if new is None:
            missing.append(core)
            return text
        lead, tail = re.match(r"\s*", text)[0], re.search(r"\s*$", text)[0]
        if new[0] in "?,.;:":
            lead = ""
        return lead + html.escape(new, quote=False) + tail

    def tag(t):
        for a in ATTRS:
            if a == "content" and not re.search(r'(name="description"|property="og:(title|description)")', t):
                continue
            t = re.sub(rf'(\s{a}=)(["\'])(.*?)\2', lambda m: m[1] + m[2] + say(m[3]).replace('"', "&quot;").replace("'", "&#39;") + m[2], t)
        return t

    out = []
    for i, part in enumerate(SKIP.split(page)):
        out.append(part if i % 2 else "".join(tag(x) if j % 2 else say(x) for j, x in enumerate(TAG.split(part))))
    return "".join(out).replace('<html lang="es"', '<html lang="en"', 1), missing
