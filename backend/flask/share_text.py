"""
Text for share-link previews (share pages and their images) in each site
language. The frontend adds the sharer's language to the link
(/s/<year>/<puuid>/<lang>), since link-preview crawlers send no useful
language of their own. The page it opens still uses the viewer's language.

Keep the languages in step with src/resources/locales.jsx.
"""
import json
from pathlib import Path

LANGS = ("en", "es", "pt", "vi", "ko")
HTML_LANG = {"en": "en", "es": "es-419", "pt": "pt-BR", "vi": "vi", "ko": "ko"}


def lang_or_en(lang) -> str:
    return lang if lang in LANGS else "en"


# Written by scripts/champion-names.mjs alongside the frontend's copy.
try:
    CHAMPION_NAMES = json.loads((Path(__file__).resolve().parent / "championNames.json").read_text(encoding="utf-8"))
except (OSError, ValueError):
    CHAMPION_NAMES = {}
_CANONICAL = {k.lower(): k for k in CHAMPION_NAMES.get("en", {})}


def champion_name(champion: str, lang: str):
    """Display name in `lang` ("MonkeyKing" -> "Wukong" / "오공"), or None if unknown."""
    key = _CANONICAL.get(str(champion).lower())
    if not key:
        return None
    return CHAMPION_NAMES.get(lang, {}).get(key) or CHAMPION_NAMES["en"].get(key)


MONTHS = {
    "en": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    "es": ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
    "pt": ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
    "vi": [f"thg {i}" for i in range(1, 13)],
    "ko": [f"{i}월" for i in range(1, 13)],
}


def week_label(start, last, lang: str) -> str:
    """"Dec 14 – 20", "14 – 20 dic", "12월 14일~20일"."""
    m = MONTHS[lang]
    a, b = start, last
    same = a.month == b.month
    if lang == "en":
        return f"{m[a.month - 1]} {a.day} – {b.day}" if same else f"{m[a.month - 1]} {a.day} – {m[b.month - 1]} {b.day}"
    if lang == "ko":
        return f"{m[a.month - 1]} {a.day}일~{b.day}일" if same else f"{m[a.month - 1]} {a.day}일~{m[b.month - 1]} {b.day}일"
    if lang == "vi":
        return f"{a.day} – {b.day} {m[a.month - 1]}" if same else f"{a.day} {m[a.month - 1]} – {b.day} {m[b.month - 1]}"
    return f"{a.day} – {b.day} {m[a.month - 1]}" if same else f"{a.day} {m[a.month - 1]} – {b.day} {m[b.month - 1]}"


def _n(v) -> str:
    return f"{v:,}"


TEXT = {
    "en": {
        # Year share page
        "title": lambda name, y: f"{name}'s Rifting Wrapped {y}",
        "description": lambda name, h, y, capped: f"{name} spent {_n(h)} hours on the Rift {'in their recent ' + str(y) + ' games' if capped else 'in ' + str(y)}. See their League of Legends year in review, then make your own.",
        "image_alt": lambda name, y: f"{name}'s {y} League of Legends stats",
        "opening": lambda name: f"Opening {name}'s Wrapped…",
        "continue": "continue",
        # Week share page
        "week_title": lambda name, label: f"{name}'s week on the Rift ({label}) | Rifting Wrapped",
        "week_og_title": lambda name: f"{name}'s week on the Rift",
        "week_summary": lambda name, g, w, label: f"{name} played {g} {'game' if g == 1 else 'games'} ({w}W {g - w}L) the week of {label}.",
        "week_summary_empty": lambda name, label: f"{name}'s League of Legends week, {label}.",
        "week_more": "See their weekly recap, then check your own week.",
        "week_image_alt": lambda name, label: f"{name}'s League of Legends stats for the week of {label}",
        "opening_week": lambda name: f"Opening {name}'s week…",
        # Images
        "img_heading": lambda y: f"RIFTING WRAPPED {y}",
        "img_recent": "RECENT GAMES",
        "img_year_fallback": "Year in Review",
        "img_games": "games played",
        "img_hours": "hours on the Rift",
        "img_win_rate": "win rate",
        "img_most_played": lambda g: f"most played · {_n(g)} {'game' if g == 1 else 'games'}",
        "img_year_empty": "Their year in League of Legends,\nin stats.",
        "img_footer": "riftingwrapped.com  ·  make your own",
        "img_week_heading": lambda label: f"MY WEEK ON THE RIFT  ·  {label.upper()}",
        "img_week_fallback": "Weekly Recap",
        "img_week_games": lambda w, l: f"games  ·  {w}W {l}L",
        "img_week_empty": "Their week in League of Legends,\nin stats.",
        "img_week_footer": "riftingwrapped.com  ·  see your own week",
    },
    "es": {
        "title": lambda name, y: f"Rifting Wrapped {y} de {name}",
        "description": lambda name, h, y, capped: f"{name} pasó {_n(h)} horas en la Grieta {'en sus partidas recientes de ' + str(y) if capped else 'en ' + str(y)}. Mira su resumen del año en League of Legends y crea el tuyo.",
        "image_alt": lambda name, y: f"Estadísticas de League of Legends {y} de {name}",
        "opening": lambda name: f"Abriendo el Wrapped de {name}…",
        "continue": "continuar",
        "week_title": lambda name, label: f"La semana de {name} en la Grieta ({label}) | Rifting Wrapped",
        "week_og_title": lambda name: f"La semana de {name} en la Grieta",
        "week_summary": lambda name, g, w, label: f"{name} jugó {g} {'partida' if g == 1 else 'partidas'} ({w}V {g - w}D) la semana del {label}.",
        "week_summary_empty": lambda name, label: f"La semana de League of Legends de {name}, {label}.",
        "week_more": "Mira su resumen semanal y luego revisa tu propia semana.",
        "week_image_alt": lambda name, label: f"Estadísticas de League of Legends de {name} de la semana del {label}",
        "opening_week": lambda name: f"Abriendo la semana de {name}…",
        "img_heading": lambda y: f"RIFTING WRAPPED {y}",
        "img_recent": "PARTIDAS RECIENTES",
        "img_year_fallback": "Resumen del año",
        "img_games": "partidas jugadas",
        "img_hours": "horas en la Grieta",
        "img_win_rate": "de victorias",
        "img_most_played": lambda g: f"más jugado · {_n(g)} {'partida' if g == 1 else 'partidas'}",
        "img_year_empty": "Su año en League of Legends,\nen estadísticas.",
        "img_footer": "riftingwrapped.com  ·  crea el tuyo",
        "img_week_heading": lambda label: f"MI SEMANA EN LA GRIETA  ·  {label.upper()}",
        "img_week_fallback": "Resumen semanal",
        "img_week_games": lambda w, l: f"partidas  ·  {w}V {l}D",
        "img_week_empty": "Su semana en League of Legends,\nen estadísticas.",
        "img_week_footer": "riftingwrapped.com  ·  mira tu semana",
    },
    "pt": {
        "title": lambda name, y: f"Rifting Wrapped {y} de {name}",
        "description": lambda name, h, y, capped: f"{name} passou {_n(h)} horas em Summoner's Rift {'nas partidas recentes de ' + str(y) if capped else 'em ' + str(y)}. Veja a retrospectiva do ano no League of Legends e faça a sua.",
        "image_alt": lambda name, y: f"Estatísticas de League of Legends {y} de {name}",
        "opening": lambda name: f"Abrindo o Wrapped de {name}…",
        "continue": "continuar",
        "week_title": lambda name, label: f"A semana de {name} em Summoner's Rift ({label}) | Rifting Wrapped",
        "week_og_title": lambda name: f"A semana de {name} em Summoner's Rift",
        "week_summary": lambda name, g, w, label: f"{name} jogou {g} {'partida' if g == 1 else 'partidas'} ({w}V {g - w}D) na semana de {label}.",
        "week_summary_empty": lambda name, label: f"A semana de League of Legends de {name}, {label}.",
        "week_more": "Veja a retrospectiva semanal e depois confira a sua semana.",
        "week_image_alt": lambda name, label: f"Estatísticas de League of Legends de {name} na semana de {label}",
        "opening_week": lambda name: f"Abrindo a semana de {name}…",
        "img_heading": lambda y: f"RIFTING WRAPPED {y}",
        "img_recent": "PARTIDAS RECENTES",
        "img_year_fallback": "Retrospectiva do ano",
        "img_games": "partidas jogadas",
        "img_hours": "horas no Rift",
        "img_win_rate": "de vitórias",
        "img_most_played": lambda g: f"mais jogado · {_n(g)} {'partida' if g == 1 else 'partidas'}",
        "img_year_empty": "O ano no League of Legends,\nem estatísticas.",
        "img_footer": "riftingwrapped.com  ·  faça o seu",
        "img_week_heading": lambda label: f"MINHA SEMANA NO RIFT  ·  {label.upper()}",
        "img_week_fallback": "Retrospectiva semanal",
        "img_week_games": lambda w, l: f"partidas  ·  {w}V {l}D",
        "img_week_empty": "A semana no League of Legends,\nem estatísticas.",
        "img_week_footer": "riftingwrapped.com  ·  veja a sua semana",
    },
    "vi": {
        "title": lambda name, y: f"Rifting Wrapped {y} của {name}",
        "description": lambda name, h, y, capped: f"{name} đã chơi Liên Minh {_n(h)} giờ {'trong các trận gần đây năm ' + str(y) if capped else 'trong năm ' + str(y)}. Xem bản tổng kết năm của họ, rồi tạo bản của bạn.",
        "image_alt": lambda name, y: f"Chỉ số Liên Minh Huyền Thoại năm {y} của {name}",
        "opening": lambda name: f"Đang mở Wrapped của {name}…",
        "continue": "tiếp tục",
        "week_title": lambda name, label: f"Tuần Liên Minh của {name} ({label}) | Rifting Wrapped",
        "week_og_title": lambda name: f"Tuần Liên Minh của {name}",
        "week_summary": lambda name, g, w, label: f"{name} đã chơi {g} trận ({w}T {g - w}B) trong tuần {label}.",
        "week_summary_empty": lambda name, label: f"Tuần Liên Minh của {name}, {label}.",
        "week_more": "Xem bản tổng kết tuần của họ, rồi xem tuần của bạn.",
        "week_image_alt": lambda name, label: f"Chỉ số Liên Minh của {name} trong tuần {label}",
        "opening_week": lambda name: f"Đang mở tuần của {name}…",
        "img_heading": lambda y: f"RIFTING WRAPPED {y}",
        "img_recent": "TRẬN GẦN ĐÂY",
        "img_year_fallback": "Tổng kết năm",
        "img_games": "trận đã chơi",
        "img_hours": "giờ đã chơi",
        "img_win_rate": "tỉ lệ thắng",
        "img_most_played": lambda g: f"chơi nhiều nhất · {_n(g)} trận",
        "img_year_empty": "Một năm Liên Minh của họ,\nqua các chỉ số.",
        "img_footer": "riftingwrapped.com  ·  tạo bản của bạn",
        "img_week_heading": lambda label: f"TUẦN LIÊN MINH CỦA TÔI  ·  {label.upper()}",
        "img_week_fallback": "Tổng kết tuần",
        "img_week_games": lambda w, l: f"trận  ·  {w}T {l}B",
        "img_week_empty": "Một tuần Liên Minh của họ,\nqua các chỉ số.",
        "img_week_footer": "riftingwrapped.com  ·  xem tuần của bạn",
    },
    "ko": {
        "title": lambda name, y: f"{name}님의 Rifting Wrapped {y}",
        "description": lambda name, h, y, capped: f"{name}님은 {y}년 {'최근 게임에서' if capped else ''} 협곡에서 {_n(h)}시간을 보냈어요. 롤 연말결산을 보고 나만의 결산도 만들어 보세요.".replace("  ", " "),
        "image_alt": lambda name, y: f"{name}님의 {y}년 리그 오브 레전드 기록",
        "opening": lambda name: f"{name}님의 Wrapped를 여는 중…",
        "continue": "계속",
        "week_title": lambda name, label: f"{name}님의 이번 주 협곡 기록 ({label}) | Rifting Wrapped",
        "week_og_title": lambda name: f"{name}님의 협곡 주간 기록",
        "week_summary": lambda name, g, w, label: f"{name}님은 {label} 주에 {g}게임을 플레이했어요 ({w}승 {g - w}패).",
        "week_summary_empty": lambda name, label: f"{name}님의 롤 주간 기록, {label}.",
        "week_more": "주간 기록을 보고 내 이번 주도 확인해 보세요.",
        "week_image_alt": lambda name, label: f"{name}님의 {label} 주 리그 오브 레전드 기록",
        "opening_week": lambda name: f"{name}님의 주간 기록을 여는 중…",
        "img_heading": lambda y: f"RIFTING WRAPPED {y}",
        "img_recent": "최근 게임",
        "img_year_fallback": "롤 연말결산",
        "img_games": "플레이한 게임",
        "img_hours": "협곡에서 보낸 시간",
        "img_win_rate": "승률",
        "img_most_played": lambda g: f"모스트 · {_n(g)}게임",
        "img_year_empty": "리그 오브 레전드 1년을\n기록으로.",
        "img_footer": "riftingwrapped.com  ·  나도 만들기",
        "img_week_heading": lambda label: f"나의 이번 주 협곡  ·  {label}",
        "img_week_fallback": "주간 기록",
        "img_week_games": lambda w, l: f"게임  ·  {w}승 {l}패",
        "img_week_empty": "리그 오브 레전드 한 주를\n기록으로.",
        "img_week_footer": "riftingwrapped.com  ·  내 주간 기록 보기",
    },
}


def text(lang: str) -> dict:
    return TEXT[lang_or_en(lang)]
