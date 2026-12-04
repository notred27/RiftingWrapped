"""
The single definition of a stored match document.

Both writers - match_consumer.py (new sign-ups) and fetch-and-store.py (the
hourly scraper) - build documents here, so every document in matches-YY has
the same shape. Before this module existed the two had drifted apart: the
scraper stored all ten participants' puuids (~900 bytes per document) and the
player's Riot ID, the consumer didn't, and both stored fields nothing reads.

A finished ("done") match document looks like:

    {
      "_id", "puuid", "matchId", "status": "done", "queueId",
      "matchInfo": {"gameCreated", "gameDuration"},
      "stats": {...extract_match_stats, stored with short names (backend/flask/stat_fields.py)...},
      "locations": {"kills": [{x, y}], "deaths": [{x, y}]},
    }

Only add a field here if the API (backend/flask/app.py) or the frontend reads
it - every byte is repeated in every match of every player.
"""

import os
import sys
from datetime import datetime, timezone

from pymongo.errors import DuplicateKeyError

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "flask"))
from stat_fields import shorten  # noqa: E402  (stored stat names, shared with the API)

def riot_id_update(match_data: dict, participant: dict, ddragon_version=None):
    """
    (filter, update) that saves a tracked player's Riot ID, level and profile
    icon as they were in this match, or None if the match doesn't carry a Riot
    ID. (Matches carry level and icon, so the scraper needs no summoner call.) Matches can arrive out of
    order (a catch-up run goes newest first), so a name only replaces one seen
    in a later game or set at sign-up: the `name_seen_at` check stops an old
    match from undoing a rename.
    """
    name, tag = participant.get("riotIdGameName"), participant.get("riotIdTagline")
    created = match_data.get("info", {}).get("gameCreation")
    if not (name and tag and created):
        return None
    seen_at = datetime.fromtimestamp(created / 1000, timezone.utc)
    fields = {"displayName": name, "tag": tag, "name_seen_at": seen_at}
    if participant.get("summonerLevel"):
        fields["level"] = participant["summonerLevel"]
    if ddragon_version and participant.get("profileIcon") is not None:
        fields["icon"] = f"https://ddragon.leagueoflegends.com/cdn/{ddragon_version}/img/profileicon/{participant['profileIcon']}.png"
    return (
        {"puuid": participant["puuid"], "$or": [{"name_seen_at": {"$lt": seen_at}}, {"name_seen_at": {"$exists": False}}]},
        {"$set": fields},
    )


# Queues whose timelines we keep kill/death positions for (Summoner's Rift).
SUMMONERS_RIFT_QUEUES = {400, 420, 430, 440, 480, 490}
# A timeline is a second Riot call per game and only feeds the kill/death map,
# so a new player's backlog fetches it for just their newest games. 20 while
# sign-ups outrun the rate limit (it was 100).
TIMELINE_GAMES = 20

# Kill/death heatmap grid (see "Per-player kill/death grid" below).
GRID_SIZE = 40          # cells per side
MAP_SIZE = 15000        # Summoner's Rift coordinates run 0..15000 on both axes

# Keep each match's raw kill/death coordinates in matches-YY as well as the
# player's grid. Off: the grid is the only copy now. The raw positions of every
# match before this was turned off are archived (see the full-db archives);
# grids can't be rebuilt from matches-YY any more.
STORE_RAW_LOCATIONS = False

# Riot participant field -> how it's summed by GET /pings.
PING_KEYS = [
    "allInPings", "assistMePings", "enemyMissingPings", "enemyVisionPings",
    "getBackPings", "needVisionPings", "onMyWayPings", "pushPings",
]

# Fields a match only needs while it waits in the queue (the consumer uses
# them to fetch and order work). Removed once the match is done.
QUEUE_ONLY_FIELDS = ("region", "created_at", "priority", "processing_started_at", "error", "timeline", "retried")

# Queue order, shared by the consumer (which match to process next) and the
# API (a player's position in line). Lower priority first; within a priority,
# first come first served by queue time. Every match a player's scan queues
# shares one created_at, and puuid breaks any tie, so the consumer finishes
# one player's matches before starting the next player's.
PRIORITY_NEW_PLAYER = 0   # no processed matches yet: waiting for their first Wrapped
PRIORITY_RESCAN = 1       # already has stats; can view their Wrapped meanwhile
# Older games saved for later: processed only when nothing above is waiting. A
# player's Wrapped doesn't wait for them, and they join totalMatches only as
# they're handled. backend/flask/app.py repeats this value.
PRIORITY_BACKFILL = 2
QUEUE_SORT = [("priority", 1), ("created_at", 1), ("puuid", 1), ("_id", 1)]
# The index claims read: status and region, then QUEUE_SORT. The producer builds
# it; the consumer drops the ones it replaced.
QUEUE_INDEX = "queue_claim_region"
QUEUE_INDEX_KEYS = [("status", 1), ("region", 1), *QUEUE_SORT]
REPLACED_QUEUE_INDEXES = ("queue_claim", "queue_order_pending", "queue_order")

# Fields older code stored that nothing reads (already dropped from the live
# collections by a one-off migration). When a writer rewrites a match,
# replacing "stats" and "matchInfo" wholesale already removes the nested ones;
# only the top-level ones need an explicit $unset (see unset_fields).
LEGACY_TOP_LEVEL_FIELDS = (
    "team",                                   # scraper: which side the player was on
)
LEGACY_NESTED_FIELDS = (
    "stats.matchId",                          # duplicate of the top-level matchId
    "stats.riotIdGameName", "stats.riotIdTagline",  # the player's own name; read from tracked-players instead
    "stats.visionScore",
    "stats.towers",                           # team total; the API uses stats.turretKills
    "stats.epicMonsters.dragonTypes",
    "stats.gameEndedInEarlySurrender",
    "matchInfo.matchId",                      # duplicate
    "matchInfo.teams",                        # all ten participants' puuids
    "matchInfo.gameType",
)


def extract_match_stats(match_data: dict, participant: dict) -> dict:
    """Per-player numbers the stats endpoints aggregate over."""
    teams = match_data.get("info", {}).get("teams", [])
    team = next((t for t in teams if t.get("teamId") == participant["teamId"]), {})
    objectives = team.get("objectives", {})

    deaths = participant.get("deaths", 0)
    kda = round((participant.get("kills", 0) + participant.get("assists", 0)) / max(1, deaths), 2)

    return {
        "champion": participant.get("championName", ""),
        "kills": participant.get("kills", 0),
        "deaths": deaths,
        "assists": participant.get("assists", 0),
        "win": participant.get("win", False),
        "kda": kda,
        "position": participant.get("teamPosition", ""),

        "magicDamageTaken": participant.get("magicDamageTaken", 0),
        "physicalDamageTaken": participant.get("physicalDamageTaken", 0),
        "trueDamageTaken": participant.get("trueDamageTaken", 0),
        "magicDamageDealt": participant.get("magicDamageDealtToChampions", 0),
        "physicalDamageDealt": participant.get("physicalDamageDealtToChampions", 0),
        "trueDamageDealt": participant.get("trueDamageDealtToChampions", 0),
        "timeCCingOthers": participant.get("timeCCingOthers", 0),

        "cs": participant.get("totalMinionsKilled", 0),
        "jungleCs": participant.get("neutralMinionsKilled", 0),
        "killingSprees": participant.get("killingSprees", 0),
        "timeSpentDead": participant.get("totalTimeSpentDead", 0),
        "turretKills": participant.get("turretKills", 0),
        "towerTakedowns": participant.get("challenges", {}).get("turretTakedowns", 0),
        "inhibitors": objectives.get("inhibitor", {}).get("kills", 0),

        "pings": {k: participant.get(k, 0) for k in PING_KEYS},
        "epicMonsters": {
            "barons": objectives.get("baron", {}).get("kills", 0),
            "dragons": objectives.get("dragon", {}).get("kills", 0),
            "riftHeralds": objectives.get("riftHerald", {}).get("kills", 0),
            "voidGrubs": objectives.get("horde", {}).get("kills", 0),
            "atakhan": objectives.get("atakhan", {}).get("kills", 0),
        },
        "gameEndedInSurrender": participant.get("gameEndedInSurrender", False),
    }


def needs_timeline(match_data: dict) -> bool:
    """The timeline is only used for kill/death positions, kept for Rift games only: skip the call otherwise."""
    return match_data.get("info", {}).get("queueId") in SUMMONERS_RIFT_QUEUES


def get_kill_death_positions(timeline_data: dict, participant_id: int, queue_id: int) -> dict:
    """Map coordinates of this player's kills and deaths (Rift queues only)."""
    if queue_id not in SUMMONERS_RIFT_QUEUES:
        return {"kills": [], "deaths": []}

    kills, deaths = [], []
    for frame in timeline_data.get("info", {}).get("frames", []):
        for event in frame.get("events", []):
            if event.get("type") != "CHAMPION_KILL":
                continue
            position = event.get("position", {})
            if event.get("killerId") == participant_id:
                kills.append({"x": position.get("x"), "y": position.get("y")})
            if event.get("victimId") == participant_id:
                deaths.append({"x": position.get("x"), "y": position.get("y")})
    return {"kills": kills, "deaths": deaths}


def build_match_fields(match_data: dict, timeline_data: dict, puuid: str) -> dict:
    """
    Everything a finished match document stores besides its identity
    (_id, puuid, matchId). Use with $set, together with unset_fields().
    """
    info = match_data["info"]
    participant = next(p for p in info["participants"] if p["puuid"] == puuid)
    queue_id = info.get("queueId", -1)

    return {
        "status": "done",
        "queueId": queue_id,
        "matchInfo": {
            "gameCreated": datetime.fromtimestamp(info.get("gameCreation", 0) / 1000, tz=timezone.utc),
            "gameDuration": info.get("gameDuration", 0),
        },
        "stats": shorten(extract_match_stats(match_data, participant)),
        "locations": get_kill_death_positions(timeline_data, participant["participantId"], queue_id),
    }


def build_match_update(fields: dict) -> dict:
    """
    The full update document for a finished match: $set of build_match_fields()
    plus the $unset of queue-only/legacy fields. Leaves out the raw kill/death
    positions when STORE_RAW_LOCATIONS is off (they live only in the player's
    grid then; see player_locations_inc).
    """
    to_set = {k: v for k, v in fields.items() if STORE_RAW_LOCATIONS or k != "locations"}
    return {"$set": to_set, "$unset": unset_fields()}


# --------------------------------------------------------------------------
# Per-player kill/death grid
#
# Heatmaps don't need every kill's exact coordinates, so each player also gets
# ONE document in player-locations-YY, counting kills and deaths per cell of a
# GRID_SIZE x GRID_SIZE grid laid over the map:
#
#   {"_id": <puuid>, "grid": 40,
#    "kills":  {"<cell>": <count>, ...},     # cell = row * 40 + col, only non-empty cells
#    "deaths": {"<cell>": <count>, ...}}
#
# col = floor(x / MAP_SIZE * 40), row = floor(y / MAP_SIZE * 40), clamped to the
# grid; y grows towards the top of the map, like the game's coordinates.
# --------------------------------------------------------------------------
def player_locations_name(year: int) -> str:
    return f"player-locations-{year % 100:02d}"


def cell_index(x, y):
    """Grid cell for a map position, or None if the position is missing."""
    if x is None or y is None:
        return None
    col = min(GRID_SIZE - 1, max(0, int(x / MAP_SIZE * GRID_SIZE)))
    row = min(GRID_SIZE - 1, max(0, int(y / MAP_SIZE * GRID_SIZE)))
    return row * GRID_SIZE + col


def grid_counts(locations: dict) -> dict:
    """{"kills": {cell: n}, "deaths": {cell: n}} for one match's raw positions."""
    out = {"kills": {}, "deaths": {}}
    for kind in ("kills", "deaths"):
        for point in (locations or {}).get(kind) or []:
            cell = cell_index(point.get("x"), point.get("y"))
            if cell is not None:
                out[kind][cell] = out[kind].get(cell, 0) + 1
    return out


def player_locations_inc(locations: dict) -> dict:
    """$inc spec adding one match's kills and deaths to a player's grid ({} if nothing to add)."""
    counts = grid_counts(locations)
    return {f"{kind}.{cell}": n for kind in counts for cell, n in counts[kind].items()}


def add_to_player_grid(collection, puuid: str, locations: dict) -> None:
    """
    Add one match's positions to the player's grid, creating it on first use.
    Callers must do this at most once per match (see the consumer and the
    scraper), because $inc is not idempotent, and the raw positions are not
    kept, so a lost or doubled add can't be repaired afterwards.
    """
    inc = player_locations_inc(locations)
    if not inc:
        return
    update = {"$inc": inc, "$setOnInsert": {"grid": GRID_SIZE}}
    try:
        collection.update_one({"_id": puuid}, update, upsert=True)
    except DuplicateKeyError:
        # Two writers created the same player's grid at once; the other won, so
        # this time it's a plain update.
        collection.update_one({"_id": puuid}, update, upsert=True)


def unset_fields() -> dict:
    """
    $unset spec to pair with $set of build_match_fields(): strips queue-only and
    legacy top-level fields. (Nested legacy fields can't be listed here - MongoDB
    rejects $unset of "stats.x" in the same update that $sets "stats" - and
    don't need to be, since that $set replaces the whole sub-document.)
    """
    return {field: "" for field in QUEUE_ONLY_FIELDS + LEGACY_TOP_LEVEL_FIELDS}
