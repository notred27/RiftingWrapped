"""Run: python backend/flask/test_weekly.py (or pytest). Needs no database."""
from datetime import datetime, timedelta, timezone
from unittest import mock

with mock.patch("requests.get", side_effect=Exception("offline")):   # app fetches ddragon on import
    import app as api

UTC_MINUS_5 = timezone(timedelta(hours=-5))
MONDAY = datetime(2026, 11, 16, tzinfo=UTC_MINUS_5)


def game(local_dt, **kw):
    return {"gameDate": local_dt.astimezone(timezone.utc), "matchId": str(local_dt), **kw}


def test_tz_param_matches_javascript_offsets():
    # Date.getTimezoneOffset() is positive west of UTC: 300 = UTC-5.
    with api.app.test_request_context("/weekly/x?tz=300"):
        tz, name = api._weekly_tz()
    assert name == "-05:00" and tz.utcoffset(None) == timedelta(hours=-5)
    with api.app.test_request_context("/weekly/x?tz=-330"):
        assert api._weekly_tz()[1] == "+05:30"


def test_sunday_night_game_counts_on_sunday():
    # 23:30 Sunday in UTC-5 is already Monday 04:30 UTC.
    sunday_night = MONDAY + timedelta(days=6, hours=23, minutes=30)
    details = api._week_details([game(MONDAY + timedelta(hours=1), win=True), game(sunday_night, win=True)],
                                MONDAY, UTC_MINUS_5)
    assert details["days"] == [1, 0, 0, 0, 0, 0, 1]
    assert details["longestWinStreak"] == 2


def test_week_start_is_local_monday_midnight():
    start = api._week_start(0, UTC_MINUS_5)
    assert start.weekday() == 0 and (start.hour, start.minute) == (0, 0)
    assert api._week_start(2, UTC_MINUS_5) == start - timedelta(weeks=2)


def test_totals_handle_zero_deaths_and_empty_week():
    assert api._week_totals([])["kda"] == 0
    assert api._week_totals([{"kills": 5, "assists": 3, "deaths": 0}])["kda"] == 8


def test_week_share_link_only_takes_a_past_or_current_monday():
    monday = api._week_start(0, timezone.utc)
    client = api.app.test_client()
    with mock.patch.object(api, "_week_share_stats", return_value=None):
        for bad in ("2026-13-01", "not-a-date", (monday + timedelta(days=1)).strftime("%Y-%m-%d"),
                    (monday + timedelta(weeks=1)).strftime("%Y-%m-%d")):
            assert client.get(f"/share/week/P1/{bad}").status_code == 404, bad
        # A real Monday but an unknown player goes to the home page.
        assert client.get(f"/share/week/P1/{monday:%Y-%m-%d}").status_code == 302


def test_week_share_page_previews_the_week_and_opens_it():
    start = api._week_start(0, timezone.utc) - timedelta(weeks=2)
    stats = {"name": "Faker", "tag": "KR1", "games": 9, "wins": 6, "kda": 4.2, "hours": 3,
             "champion": "Ahri", "championGames": 4}
    with mock.patch.object(api, "_week_share_stats", return_value=stats):
        html = api.app.test_client().get(f"/share/week/P1/{start:%Y-%m-%d}").get_data(as_text=True)
    assert "Faker played 9 games (6W 3L)" in html
    assert f"/share/week/P1/{start:%Y-%m-%d}/image.jpg" in html
    assert "/player/P1/week?week=2&amp;from=share" in html or "/player/P1/week?week=2\\u0026from=share" in html


def test_week_label_spans_months():
    assert api._week_label(datetime(2026, 11, 30, tzinfo=timezone.utc)) == "NOV 30 - DEC 6"
    assert api._week_label(datetime(2026, 12, 14, tzinfo=timezone.utc)) == "DEC 14 - 20"


def test_week_share_image_renders():
    from share_image import render_week_image
    with mock.patch("share_image._splash", return_value=None):
        jpeg = render_week_image({"name": "Faker", "tag": "KR1", "games": 9, "wins": 6, "kda": 4.2,
                                  "champion": "Ahri", "championGames": 4}, "DEC 14 - 20")
        empty = render_week_image({"name": "페이커", "tag": "KR1", "games": 0}, "DEC 14 - 20")
    assert jpeg[:2] == b"\xff\xd8" and empty[:2] == b"\xff\xd8"


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("weekly tests passed")
