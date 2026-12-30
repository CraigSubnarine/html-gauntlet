"""Builds js/data.js and assets/trainers/ from PokeAPI's CSVs plus the old cs-tcg gauntlet data.
Run once from the game folder:  python tools/build-data.py
"""
import ast, csv, io, json, random, re, urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OLD = ROOT.parent.parent / "PokemonProject/cs-tcg.old/cs-tcg-backend/cs_tcg_app/gauntlet"
CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/"


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "arcade-build"})
    return urllib.request.urlopen(req, timeout=60).read()


def table(name):
    return list(csv.DictReader(io.StringIO(fetch(CSV + name + ".csv").decode("utf-8"))))


def pretty(slug):
    return " ".join(w.capitalize() for w in slug.split("-"))


type_names = {r["id"]: r["identifier"] for r in table("types")}
poke = {int(r["id"]): r for r in table("pokemon")}
spec = {int(r["id"]): r for r in table("pokemon_species")}
stats, types = defaultdict(dict), defaultdict(dict)
STAT = {"1": "hp", "2": "atk", "3": "def", "4": "spa", "5": "spd", "6": "spe"}
for r in table("pokemon_stats"):
    if r["stat_id"] in STAT:
        stats[int(r["pokemon_id"])][STAT[r["stat_id"]]] = int(r["base_stat"])
for r in table("pokemon_types"):
    types[int(r["pokemon_id"])][int(r["slot"])] = type_names[r["type_id"]]


def mon(pid, sid, name, gen):
    s, st = spec[sid], stats[pid]
    return {"n": name, "t": [types[pid][k] for k in sorted(types[pid])],
            "s": [st[k] for k in ("hp", "atk", "def", "spa", "spd", "spe")], "g": gen,
            "from": int(s["evolves_from_species_id"]) if s["evolves_from_species_id"] else None,
            "leg": int(s["is_legendary"] == "1" or s["is_mythical"] == "1")}


dex = {sid: mon(sid, sid, pretty(s["identifier"]), int(s["generation_id"])) for sid, s in spec.items() if sid in stats}
chain = defaultdict(list)
for sid, s in spec.items():
    chain[s["evolution_chain_id"]].append(sid)
for sid in dex:
    dex[sid]["fam"] = sorted(i for i in chain[spec[sid]["evolution_chain_id"]] if i in dex)

# Regional forms (same rules as the old pokedex builder).
REGIONS = {"alola": 7, "galar": 8, "hisui": 8, "paldea": 9}
LABEL = {"alola": "Alolan", "galar": "Galarian", "hisui": "Hisuian", "paldea": "Paldean"}
form_ids, forms = {}, []
for pid, p in sorted(poke.items()):
    parts = p["identifier"].split("-")
    region = next((t for t in parts if t in REGIONS), None)
    sid = int(p["species_id"])
    if pid <= 10000 or not region or "cap" in parts or (sid, region) in form_ids or pid not in stats:
        continue
    form_ids[(sid, region)] = pid
    forms.append((pid, sid, region))
for pid, sid, region in forms:
    d = mon(pid, sid, f"{LABEL[region]} {pretty(spec[sid]['identifier'])}", REGIONS[region])
    d["fam"] = [form_ids.get((m, region), m) for m in dex[sid]["fam"]]
    d["from"] = form_ids.get((d["from"], region), d["from"])
    d["form"] = region
    dex[pid] = d
# A new evolution of an old species (Perrserker, Obstagoon...) hangs off the regional form.
for sid, d in dex.items():
    if d.get("form") or d["from"] is None:
        continue
    cands = [(r, f) for (s, r), f in form_ids.items() if s == d["from"] and REGIONS[r] == d["g"]]
    if len(cands) == 1 and (sid, cands[0][0]) not in form_ids:
        d["from"] = cands[0][1]
        d["fam"] = sorted(set(d["fam"]) | {cands[0][1]})
        dex[cands[0][1]]["fam"] = sorted(set(dex[cands[0][1]]["fam"]) | {sid})


def stage(i, seen=()):
    f = dex[i]["from"]
    return 1 if f not in dex or f in seen else 1 + stage(f, (*seen, i))


for i in dex:
    dex[i]["st"] = stage(i)

# Ultra Beasts and Paradox Pokémon are never used.
BANNED = {793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806, 984, 985, 986, 987, 988, 989, 990, 991, 992,
          993, 994, 995, 1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023}
for i in BANNED & set(dex):
    dex[i]["ban"] = 1

# Routes: every species each place had in the region's own games.
NATIVE = {
    "kanto": "red blue yellow firered leafgreen", "johto": "gold silver crystal heartgold soulsilver",
    "hoenn": "ruby sapphire emerald omega-ruby alpha-sapphire",
    "sinnoh": "diamond pearl platinum brilliant-diamond shining-pearl", "unova": "black white black-2 white-2",
    "kalos": "x y", "alola": "sun moon ultra-sun ultra-moon", "galar": "sword shield",
}
region_name = {r["id"]: r["identifier"] for r in table("regions")}
versions = {r["id"]: r["identifier"] for r in table("versions")}
locations = {r["id"]: r for r in table("locations")}
areas = {r["id"]: r["location_id"] for r in table("location_areas")}
pools = defaultdict(set)
for r in table("encounters"):
    loc = locations[areas[r["location_area_id"]]]
    region = region_name.get(loc["region_id"])
    if region not in NATIVE or versions[r["version_id"]] not in NATIVE[region].split():
        continue
    pid = int(r["pokemon_id"])
    pid = pid if pid in dex else int(poke[pid]["species_id"])
    if not dex[pid]["leg"]:
        pools[(region, loc["identifier"])].add(pid)
routes = defaultdict(list)
for (region, slug), ids in sorted(pools.items()):
    if len(ids) >= 3:
        routes[region].append([pretty(slug.removeprefix(region + "-")), sorted(ids)])

# Paldea has no encounter data: reuse the old type-themed areas.
tree = ast.parse((OLD / "build_paldea_encounters.py").read_text(encoding="utf-8"))
keep = [n for n in tree.body
        if (isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") in ("AREA_TYPES", "TARGET_MIN"))
        or (isinstance(n, ast.FunctionDef) and n.name in ("_fits", "bucket_areas"))]
ns = {"random": random}
exec(compile(ast.Module(body=keep, type_ignores=[]), "paldea", "exec"), ns)
paldea_dex = next(r["id"] for r in table("pokedexes") if r["identifier"] == "paldea")
ids = [int(r["species_id"]) for r in table("pokemon_dex_numbers") if r["pokedex_id"] == paldea_dex]
pal = ns["bucket_areas"]({i: dex[i]["t"] for i in sorted(ids) if not dex[i]["leg"]})
routes["paldea"] = [[a, p] for a, p in pal.items() if len(p) >= 3]

load = lambda n: json.loads((OLD / "data" / n).read_text(encoding="utf-8"))
data = {"dex": dex, "routes": routes, "leaders": load("leaders.json"), "starters": load("starters.json"),
        "chart": load("type_chart.json")}
(ROOT / "js/data.js").write_text("const DATA = " + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n", encoding="utf-8")
print(len(dex), "pokemon;", {r: len(v) for r, v in routes.items()})

# Trainer art (Pokemon Showdown), saved with the game.
OVERRIDE = {"larry-e4": "larry", "agatha": "agatha-gen3", "drake": "drake-gen3", "lorelei": "lorelei-gen3",
            "phoebe": "phoebe-gen3", "tate-and-liza": "tate"}
missing = []
for slug in sorted({l["slug"] for r in data["leaders"].values() for l in r}):
    out = ROOT / f"assets/trainers/{slug}.png"
    if out.exists():
        continue
    name = OVERRIDE.get(slug, re.sub(r"[^a-z0-9]", "", slug))
    try:
        out.write_bytes(fetch(f"https://play.pokemonshowdown.com/sprites/trainers/{name}.png"))
    except Exception:
        missing.append(slug)
print("no trainer art:", missing)

# Each region's real gym badges (PokeAPI's numbering), in the order the leaders are fought. Alola has no badges.
BADGES = {"kanto": range(1, 9), "johto": range(9, 17), "hoenn": range(17, 25), "sinnoh": range(25, 33),
          "unova": [33, 34, 36, 37, 38, 39, 40, 41], "kalos": range(43, 51),
          "galar": [51, 52, 53, 54, 56, 57, 59, 60], "paldea": range(70, 78)}
(ROOT / "assets/badges").mkdir(exist_ok=True)
for region, ids in BADGES.items():
    for i, n in enumerate(ids):
        out = ROOT / f"assets/badges/{region}-{i}.png"
        if not out.exists():
            out.write_bytes(fetch(f"https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/badges/{n}.png"))
