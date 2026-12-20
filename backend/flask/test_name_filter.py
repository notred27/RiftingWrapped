"""Run: python backend/flask/test_name_filter.py (or pytest)."""
from name_filter import has_link, is_offensive

BLOCKED = [
    "N1gg3r squad", "niiiggers", "F U C K", "f.u.c.k this", "fuuuuck", "Sh!t team", "$hit", "motherfuckers",
    "faggots", "Retards Inc", "dumb ass", "asses", "Bitchez", "Hitler fan club", "nazis", "kys",
    "maricón", "Hijo de puta", "puta", "병신들", "ㅅㅂ", "개새끼 모임", "đm tụi mày", "lồn", "the rapist",
]
ALLOWED = [
    "Duo queue suffering", "Scunthorpe United", "Class of 2026", "Spicy Duo", "Assassins only",
    "Grape escape", "Therapist meetup", "Raccoons", "Push it to the limit", "Niger Delta", "Cockatoo crew",
    "Cumulative wins", "Analysis paralysis", "Sussex smurfs", "Office league", "롤 친구들", "Bạn bè lớn",
    "Team 1", "Gold or bust", "Mid or feed",
]


def test_blocks_slurs_and_profanity_with_disguises():
    missed = [n for n in BLOCKED if not is_offensive(n)]
    assert not missed, missed


def test_allows_ordinary_names():
    wrong = [n for n in ALLOWED if is_offensive(n)]
    assert not wrong, wrong


def test_links():
    assert has_link("join www.example.com") and has_link("https://x.io") and has_link("free-rp.gg")
    assert not has_link("Gold or bust") and not has_link("Mr. Smith's team")


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("name filter tests passed")
