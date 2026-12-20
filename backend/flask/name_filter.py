"""
Checks for user-chosen names (friends board names): slurs, profanity and links.

Anyone with a board's invite link sees its name, including in link previews,
so names are checked here on the server. It's a word list, so it can be
dodged with enough effort; it's meant to stop the obvious cases, including
common disguises:

- case, accents and look-alike digits/symbols ("N1gg3r", "fÜck", "$h!t")
- repeated letters ("fuuuuck") and spaces or punctuation between letters ("f.u.c.k")

Three lists, chosen to avoid blocking innocent words (the "Scunthorpe problem"):

- ANYWHERE: matched anywhere inside a word. Letters spelled out one at a time
  ("f u c k") count as one word, but whole words aren't joined ("push it" isn't
  "shit"). Only words that don't hide inside ordinary words go here: "rapist"
  (therapist) and "coons" (raccoons) are whole words instead.
- WHOLE_WORDS: matched only as a whole word (plurals too), because they're
  also parts of normal words: "ass" (class), "cunt" (Scunthorpe), "spic" (spicy).
- EXACT_TEXT: matched as written, for scripts where the accent-stripping and
  look-alike handling above would do harm (Korean, Vietnamese).

Add words here when one gets through; tests are in test_name_filter.py.
"""
import re
import unicodedata

ANYWHERE = [
    # slurs
    "nigger", "nigga", "niggah", "faggot", "fagot", "chink", "kike", "wetback", "raghead",
    "towelhead", "sandnigger", "shemale", "tranny", "trannie", "retard", "beaner",
    "pajeet", "zipperhead", "golliwog", "darkie",
    # hate symbols and violence
    "hitler", "heilhitler", "siegheil", "whitepower", "kkk", "killyourself",
    "pedophile", "paedophile", "molester",
    # profanity and sexual content
    "fuck", "motherfuck", "shit", "bitch", "whore", "slut", "asshole", "bastard", "dickhead",
    "cocksucker", "blowjob", "handjob", "jizz", "wanker", "porn", "hentai", "dildo",
    # Spanish / Portuguese
    "maricon", "pendejo", "culero", "caralho", "buceta", "arrombado", "filhodaputa",
    "hijodeputa", "chupapija",
]

WHOLE_WORDS = [
    "ass", "cunt", "spic", "fag", "dyke", "coon", "gook", "paki", "nazi", "rape", "rapist", "pedo", "kys",
    "dick", "cock", "pussy", "cum", "anal", "twat", "tit", "tits", "boob", "boobs", "penis",
    "vagina", "sex", "nude", "nudes", "cuck",
    "puta", "puto", "mierda", "verga", "joto", "cabron", "merda", "viado", "vadia", "porra",
]

EXACT_TEXT = [
    # Korean
    "씨발", "시발", "씨팔", "ㅅㅂ", "ㅆㅂ", "병신", "ㅂㅅ", "개새끼", "새끼", "좆", "지랄", "니미", "느금마",
    "애미", "애비", "창녀", "걸레", "섹스", "꺼져", "닥쳐", "미친년", "미친놈",
    # Vietnamese (with diacritics: without them some are everyday words)
    "địt", "đụ", "lồn", "cặc", "đéo", "đĩ", "đm", "vcl", "vkl", "dcm", "clmm",
]

LOOKALIKES = str.maketrans({
    "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a",
    "5": "s", "$": "s", "7": "t", "+": "t", "8": "b", "9": "g",
})

URL = re.compile(r"https?://|www\.|\b[\w-]+\.(com|net|org|gg|io|xyz|ru|cn|ly|me|tv|co)\b", re.I)


def _latin(text: str) -> str:
    """Lowercase, accents off, look-alike characters swapped for letters."""
    text = unicodedata.normalize("NFKD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return text.translate(LOOKALIKES)


def _letters_pattern(word: str) -> str:
    """Each letter may repeat: "fuck" also matches "fuuuck"."""
    return "".join(f"{re.escape(c)}+" for c in word)


_ANYWHERE_RE = re.compile("|".join(_letters_pattern(w) for w in ANYWHERE))
_WHOLE_RE = re.compile(r"^(?:" + "|".join(_letters_pattern(w) for w in WHOLE_WORDS) + r")(?:e?s|z)?$")


def is_offensive(name: str) -> bool:
    raw = unicodedata.normalize("NFC", name.lower())
    if any(w in raw.replace(" ", "") for w in EXACT_TEXT):
        return True
    tokens = re.findall(r"[a-z]+", _latin(name))
    words = _join_spelled_out(tokens)
    if any(_ANYWHERE_RE.search(w) for w in words):
        return True
    return any(_WHOLE_RE.match(w) for w in tokens + words)


def _join_spelled_out(tokens):
    """["f", "u", "c", "k", "off"] -> ["fuck", "off"]: runs of single letters become one word."""
    words, run = [], ""
    for t in tokens:
        if len(t) == 1:
            run += t
            continue
        if run:
            words.append(run)
            run = ""
        words.append(t)
    return words + ([run] if run else [])


def has_link(name: str) -> bool:
    return bool(URL.search(name))
