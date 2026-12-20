"""
The 1200x630 preview image shown when someone posts a player's share link
(Discord, X/Twitter, iMessage, Slack...). Link-preview crawlers don't run
JavaScript, so this is drawn on the server: the player's name, headline stats
and their most-played champion's splash art, in the site's colours.

Fonts are bundled in ./fonts (SIL Open Font License; see the OFL-*.txt files)
because the server has no guarantee of any system fonts. Text is drawn in the
sharer's language (share_text.py). Each string uses the first bundled font
that has all its characters: the display font, then Lato (which also covers
Vietnamese), then Noto Sans KR for Korean when that file is present. Without
it, Korean previews are drawn in English.
"""

import io
import re
import threading
from collections import OrderedDict
from pathlib import Path

import requests
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

from share_text import champion_name, lang_or_en, text as share_text

WIDTH, HEIGHT = 1200, 630
PAD = 64

BG = (10, 14, 20)              # --bg-color
TEXT = (255, 255, 255)
MUTED = (157, 163, 166)        # --text-muted-color
ACCENT = (224, 66, 143)        # --accent-text

FONT_DIR = Path(__file__).resolve().parent / "fonts"
DISPLAY_FONT = FONT_DIR / "BricolageGrotesque-ExtraBold.ttf"
BOLD_FONT = FONT_DIR / "Lato-Bold.ttf"
BODY_FONT = FONT_DIR / "Lato-Regular.ttf"
KOREAN_FONT = FONT_DIR / "NotoSansKR-Bold.ttf"      # optional; see the module docstring

SPLASH_URL = "https://ddragon.leagueoflegends.com/cdn/img/champion/splash/{}_0.jpg"

# Match data's championName -> Data Dragon id / display name, where they differ.
SPLASH_ID_OVERRIDES = {"FiddleSticks": "Fiddlesticks"}
DISPLAY_NAME_OVERRIDES = {
    "MonkeyKing": "Wukong", "FiddleSticks": "Fiddlesticks", "KSante": "K'Sante",
    "Chogath": "Cho'Gath", "Kaisa": "Kai'Sa", "Khazix": "Kha'Zix", "KogMaw": "Kog'Maw",
    "Velkoz": "Vel'Koz", "Belveth": "Bel'Veth", "RekSai": "Rek'Sai", "Nunu": "Nunu & Willump",
    "Renata": "Renata Glasc", "DrMundo": "Dr. Mundo", "JarvanIV": "Jarvan IV",
}

_fonts = {}
_cmaps = {}
_splash_cache = OrderedDict()   # champion -> RGB image (or None if it couldn't be fetched)
SPLASH_CACHE_SIZE = 40
_splash_lock = threading.Lock()   # renders run on several threads; held only around the cache


def _font(path: Path, size: int) -> ImageFont.FreeTypeFont:
    key = (path, size)
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(str(path), size)
    return _fonts[key]


def _covers(path: Path, text: str) -> bool:
    if path not in _cmaps:
        _cmaps[path] = set(TTFont(str(path)).getBestCmap()) if path.exists() else set()
    return all(ord(c) in _cmaps[path] or c.isspace() for c in text)


def _face(preferred: Path, text: str):
    """The first font, starting with `preferred`, that can draw all of `text`; None if none can."""
    fallbacks = [preferred] + ([BOLD_FONT] if preferred == DISPLAY_FONT else []) + [KOREAN_FONT]
    return next((path for path in fallbacks if _covers(path, text)), None)


def _draw(draw, xy, text: str, preferred: Path, size: int, fill, **kwargs):
    draw.text(xy, text, font=_font(_face(preferred, text) or preferred, size), fill=fill, **kwargs)


def _lang(lang) -> str:
    """The language to draw in: Korean needs its font, else the preview is drawn in English."""
    lang = lang_or_en(lang)
    return "en" if lang == "ko" and not KOREAN_FONT.exists() else lang


def champion_display_name(champion: str, lang: str = "en") -> str:
    name = champion_name(champion, lang)
    if name:
        return name
    if champion in DISPLAY_NAME_OVERRIDES:
        return DISPLAY_NAME_OVERRIDES[champion]
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", champion)   # "LeeSin" -> "Lee Sin"


def _name_and_tiles(draw, stats, fallback: str, tiles):
    """The player's name (or `fallback` when no bundled font has its script), then a 2x2 grid of tiles."""
    name, tag = stats.get("name") or "", stats.get("tag") or ""
    face = _face(DISPLAY_FONT, name + tag) if name else None
    if face:
        name_font = _fit(draw, f"{name}#{tag}", face, 700, 84, 40)
        draw.text((PAD, 104), name, font=name_font, fill=TEXT)
        draw.text((PAD + draw.textlength(name, font=name_font), 104), f"#{tag}", font=name_font, fill=MUTED)
    else:
        # The player's name is still in the link's title text.
        _draw(draw, (PAD, 104), fallback, DISPLAY_FONT, 84, TEXT)

    for i, (value, label) in enumerate(tiles):
        col, row = i % 2, i // 2
        x, y = PAD + col * 340, 262 + row * 130
        value_font = _fit(draw, value, _face(DISPLAY_FONT, value) or DISPLAY_FONT, 320, 58, 30)
        draw.text((x, y), value, font=value_font, fill=TEXT)
        _draw(draw, (x, y + 70), label, BODY_FONT, 22, MUTED)


def _splash(champion: str):
    if not champion:
        return None
    with _splash_lock:
        if champion in _splash_cache:
            _splash_cache.move_to_end(champion)
            return _splash_cache[champion]
    image = None
    try:
        resp = requests.get(SPLASH_URL.format(SPLASH_ID_OVERRIDES.get(champion, champion)), timeout=5)
        resp.raise_for_status()
        image = Image.open(io.BytesIO(resp.content)).convert("RGB")
    except Exception:
        pass   # draw without art rather than fail the preview
    with _splash_lock:
        _splash_cache[champion] = image
        _splash_cache.move_to_end(champion)
        if len(_splash_cache) > SPLASH_CACHE_SIZE:
            _splash_cache.popitem(last=False)
    return image


def _fit(draw, text: str, path: Path, max_width: int, start: int, smallest: int):
    """Largest font size (stepping down from `start`) at which `text` fits."""
    size = start
    while size > smallest and draw.textlength(text, font=_font(path, size)) > max_width:
        size -= 2
    return _font(path, size)


def _background(champion: str) -> Image.Image:
    canvas = Image.new("RGB", (WIDTH, HEIGHT), BG)
    splash = _splash(champion)
    if splash is not None:
        # Cover the right ~70% of the card, fading into the background on the left.
        scale = HEIGHT / splash.height
        art = splash.resize((round(splash.width * scale), HEIGHT), Image.LANCZOS)
        if art.width < 860:
            art = splash.resize((860, round(splash.height * 860 / splash.width)), Image.LANCZOS)
        x = WIDTH - art.width
        canvas.paste(art, (x, 0))

        fade = Image.new("L", (WIDTH, 1))
        for i in range(WIDTH):
            # Opaque background behind the text, clearing to ~25% over the art.
            t = min(1.0, max(0.0, (i - 360) / 520))
            fade.putpixel((i, 0), round(255 * (1 - 0.75 * t)))
        fade = fade.resize((WIDTH, HEIGHT))
        canvas = Image.composite(Image.new("RGB", (WIDTH, HEIGHT), BG), canvas, fade)

    return canvas


def render_share_image(stats: dict, year: int, lang: str = "en") -> bytes:
    """
    stats: {"name", "tag", "games", "wins", "hours", "champion", "championGames"}
    lang: the sharer's language (share_text.py). Returns JPEG bytes.
    """
    lang = _lang(lang)
    t = share_text(lang)
    canvas = _background(stats.get("champion"))
    draw = ImageDraw.Draw(canvas)

    heading = t["img_heading"](year) + (f"  ·  {t['img_recent']}" if stats.get("matchCap") else "")   # not the whole year
    _draw(draw, (PAD, 58), heading, BOLD_FONT, 26, ACCENT)

    games = stats.get("games") or 0
    tiles = []
    if games:
        tiles = [
            (f"{games:,}", t["img_games"]),
            (f"{stats.get('hours') or 0:,}", t["img_hours"]),
            (f"{round(100 * (stats.get('wins') or 0) / games)}%", t["img_win_rate"]),
        ]
        champ = stats.get("champion")
        if champ:
            tiles.append((champion_display_name(champ, lang), t["img_most_played"](stats.get("championGames", 0))))
    _name_and_tiles(draw, stats, t["img_year_fallback"], tiles)
    if not games:
        _draw(draw, (PAD, 270), t["img_year_empty"], BOLD_FONT, 40, TEXT, spacing=10)

    _draw(draw, (PAD, HEIGHT - 76), t["img_footer"], BODY_FONT, 24, MUTED)

    out = io.BytesIO()
    canvas.save(out, "JPEG", quality=86, optimize=True)
    return out.getvalue()


def render_week_image(stats: dict, label: str, lang: str = "en") -> bytes:
    """
    The link preview for a weekly recap. stats: {"name", "tag", "games", "wins",
    "kda", "hours", "champion", "championGames"}; label: the week in `lang`, e.g.
    "Dec 14 – 20". Returns JPEG bytes.
    """
    lang = _lang(lang)
    t = share_text(lang)
    canvas = _background(stats.get("champion"))
    draw = ImageDraw.Draw(canvas)

    _draw(draw, (PAD, 58), t["img_week_heading"](label), BOLD_FONT, 26, ACCENT)

    games = stats.get("games") or 0
    tiles = []
    if games:
        wins = stats.get("wins") or 0
        tiles = [
            (f"{games:,}", t["img_week_games"](wins, games - wins)),
            (f"{round(100 * wins / games)}%", t["img_win_rate"]),
            (f"{stats.get('kda') or 0:.2f}", "KDA"),
        ]
        champ = stats.get("champion")
        if champ:
            tiles.append((champion_display_name(champ, lang), t["img_most_played"](stats.get("championGames", 0))))
        else:
            tiles.append((f"{stats.get('hours') or 0:,}", t["img_hours"]))
    _name_and_tiles(draw, stats, t["img_week_fallback"], tiles)
    if not games:
        _draw(draw, (PAD, 270), t["img_week_empty"], BOLD_FONT, 40, TEXT, spacing=10)

    _draw(draw, (PAD, HEIGHT - 76), t["img_week_footer"], BODY_FONT, 24, MUTED)

    out = io.BytesIO()
    canvas.save(out, "JPEG", quality=86, optimize=True)
    return out.getvalue()
