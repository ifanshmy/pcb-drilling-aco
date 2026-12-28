"""
KKMM4843 - PCB drilling with ACO, PSO and GA

Question: can one machine drill 480 boards in 120 minutes?

How to run (install the one library first:  pip install matplotlib)
    python pcb_drilling.py            run the tests, 30 trials and graphs
    python pcb_drilling.py animate    make the drilling animation (run the line above first)
    python pcb_drilling.py tune       compare settings, using different seeds (101-110)

All output files are saved in the "results" folder.
"""

import csv
import math
import platform
import random
import shutil
import statistics
import sys
import time
from pathlib import Path

import matplotlib
import matplotlib.pyplot as plt
from matplotlib.animation import FuncAnimation

plt.rcParams["font.family"] = ["Times New Roman", "DejaVu Serif"]  # match the report
plt.rcParams["font.size"] = 12


# ============================================================
# 1. INPUTS FROM THE ASSIGNMENT
# ============================================================

HOME = 0  # H is stored as point 0

# point number: (x, y) in mm
POINTS = {
    HOME: (0, 0),
    1: (10, 65),    2: (10, 160),   3: (15, 90),    4: (20, 25),
    5: (20, 120),   6: (35, 75),    7: (40, 165),   8: (50, 120),
    9: (60, 30),    10: (65, 135),  11: (75, 75),   12: (80, 165),
    13: (100, 15),  14: (100, 120), 15: (120, 15),  16: (130, 100),
    17: (135, 65),  18: (135, 165), 19: (150, 65),  20: (150, 170),
}
HOLES = list(range(1, 21))

SPEED = 150            # mm per second
DRILL_TIME = 0.20      # seconds per hole
HANDLING_TIME = 5.00   # seconds per board
BOARDS = 480
DEADLINE = 120         # minutes

SEEDS = range(1, 11)          # seeds 1 to 10
EVALUATIONS_PER_TRIAL = 3000

RESULTS = Path(__file__).parent / "results"


# ============================================================
# 2. SETTINGS FOR EACH METHOD
#    Lowest mean distance in "tune" (seeds 101-110), then kept fixed.
# ============================================================

ACO_SETTINGS = {
    "ants": 20,                 # routes built per round
    "pheromone_weight": 1,      # how strongly ants follow pheromone
    "distance_weight": 3,       # how strongly ants prefer near holes
    "evaporation": 0.1,         # part of the pheromone lost each round
}
PSO_SETTINGS = {
    "particles": 20,
    "inertia": 0.8,             # how much old velocity is kept
    "personal_pull": 1.49,      # pull towards the particle's own best
    "global_pull": 1.49,        # pull towards the swarm's best
}
GA_SETTINGS = {
    "population": 50,
    "tournament": 3,            # routes that compete to be a parent
    "crossover_chance": 0.9,
    "mutation_chance": 0.6,
}


# ============================================================
# 3. DISTANCE, TIME AND ROUTE CHECK
# ============================================================

def distance(a, b):
    """Straight-line distance between two points, in mm."""
    return math.dist(POINTS[a], POINTS[b])


def check_route(route):
    """Stop with an error unless every hole appears exactly once."""
    if sorted(route) != HOLES:
        missing = [hole for hole in HOLES if hole not in route]
        repeated = [hole for hole in HOLES if route.count(hole) > 1]
        raise ValueError(f"Invalid route. Missing: {missing}, repeated: {repeated}")


def route_length(route):
    """Total distance: H -> all holes in order -> H."""
    check_route(route)
    path = [HOME] + route + [HOME]
    return sum(distance(a, b) for a, b in zip(path, path[1:]))


def board_time(length, handling=HANDLING_TIME):
    """Seconds for one board = travel + drilling + handling."""
    return length / SPEED + len(HOLES) * DRILL_TIME + handling


def batch_time(length, handling=HANDLING_TIME):
    """Minutes for all 480 boards."""
    return board_time(length, handling) * BOARDS / 60


def meets_deadline(length, handling=HANDLING_TIME):
    return batch_time(length, handling) <= DEADLINE


class Evaluator:
    """Measures routes, counts every one, and remembers the best."""

    def __init__(self):
        self.count = 0
        self.best_length = math.inf
        self.best_route = None
        self.history = []  # best length so far, after each evaluation

    def has_budget(self):
        return self.count < EVALUATIONS_PER_TRIAL

    def measure(self, route):
        if not self.has_budget():
            raise RuntimeError("The evaluation budget is already used up")
        length = route_length(route)
        self.count += 1
        if length < self.best_length:
            self.best_length = length
            self.best_route = route.copy()
        self.history.append(self.best_length)
        return length


# ============================================================
# 4. FACTORY BASELINE: ALWAYS GO TO THE NEAREST HOLE
# ============================================================

def nearest_neighbour():
    route = []
    current = HOME
    unvisited = HOLES.copy()
    while unvisited:
        # If two holes are equally near, the lower ID wins.
        nearest = min(unvisited, key=lambda hole: (distance(current, hole), hole))
        route.append(nearest)
        unvisited.remove(nearest)
        current = nearest
    return route


# ============================================================
# 5. ANT COLONY OPTIMISATION (ACO)
#    Ants build routes. Edges in short routes collect more
#    pheromone, so later ants choose them more often.
# ============================================================

def build_ant_route(pheromone, settings, rng):
    """One ant starts at H and picks holes until none are left."""
    route = []
    current = HOME
    unvisited = HOLES.copy()
    while unvisited:
        # Near holes and edges with more pheromone get a higher score.
        scores = [
            pheromone[current][hole] ** settings["pheromone_weight"]
            * (1 / distance(current, hole)) ** settings["distance_weight"]
            for hole in unvisited
        ]
        # A higher score means a higher chance, not a certain choice.
        chosen = rng.choices(unvisited, weights=scores)[0]
        route.append(chosen)
        unvisited.remove(chosen)
        current = chosen
    return route


def run_aco(seed, settings):
    rng = random.Random(seed)
    evaluator = Evaluator()

    # Every edge starts with the same pheromone.
    size = len(POINTS)
    pheromone = [[1.0] * size for _ in range(size)]

    while evaluator.has_budget():
        # Step 1: each ant builds a route and we measure it.
        round_results = []
        for _ in range(settings["ants"]):
            if not evaluator.has_budget():
                break
            route = build_ant_route(pheromone, settings, rng)
            round_results.append((evaluator.measure(route), route))

        # Step 2: evaporation. Old pheromone fades on every edge.
        for a in range(size):
            for b in range(size):
                pheromone[a][b] *= 1 - settings["evaporation"]

        # Step 3: reinforcement. Shorter routes add more pheromone.
        for length, route in round_results:
            path = [HOME] + route + [HOME]
            for a, b in zip(path, path[1:]):
                pheromone[a][b] += 100 / length
                pheromone[b][a] = pheromone[a][b]  # same edge both ways

    return evaluator


# ============================================================
# 6. PARTICLE SWARM OPTIMISATION (PSO)
#    Each particle holds 20 numbers ("keys"), one per hole.
#    Sorting the keys gives the drilling order.
# ============================================================

def keys_to_route(keys):
    """Smallest key is drilled first. Equal keys: lower hole ID first."""
    return sorted(HOLES, key=lambda hole: (keys[hole - 1], hole))


def run_pso(seed, settings):
    rng = random.Random(seed)
    evaluator = Evaluator()

    # Step 1: start with random keys and small random velocities.
    swarm = []
    for _ in range(settings["particles"]):
        keys = [rng.random() for _ in HOLES]
        velocity = [rng.uniform(-0.1, 0.1) for _ in HOLES]
        length = evaluator.measure(keys_to_route(keys))
        swarm.append({
            "keys": keys,
            "velocity": velocity,
            "best_keys": keys.copy(),
            "best_length": length,
        })

    leader = min(swarm, key=lambda particle: particle["best_length"])
    global_best_keys = leader["best_keys"].copy()
    global_best_length = leader["best_length"]

    while evaluator.has_budget():
        for particle in swarm:
            if not evaluator.has_budget():
                break

            # Step 2: update each velocity, then move each key.
            for i in range(len(HOLES)):
                key = particle["keys"][i]
                old_velocity = settings["inertia"] * particle["velocity"][i]
                to_own_best = (settings["personal_pull"] * rng.random()
                               * (particle["best_keys"][i] - key))
                to_global_best = (settings["global_pull"] * rng.random()
                                  * (global_best_keys[i] - key))
                particle["velocity"][i] = old_velocity + to_own_best + to_global_best
                particle["keys"][i] = key + particle["velocity"][i]

            # Step 3: measure the new route and update both bests.
            length = evaluator.measure(keys_to_route(particle["keys"]))
            if length < particle["best_length"]:
                particle["best_length"] = length
                particle["best_keys"] = particle["keys"].copy()
            if length < global_best_length:
                global_best_length = length
                global_best_keys = particle["keys"].copy()

    return evaluator


# ============================================================
# 7. GENETIC ALGORITHM (GA)
#    Each individual is a route. Good routes become parents and
#    pass parts of their order to their children.
# ============================================================

def select_parent(population, settings, rng):
    """Tournament: pick a few routes at random and keep the shortest."""
    competitors = rng.sample(population, settings["tournament"])
    return min(competitors)[1]  # each item is (length, route)


def order_crossover(parent1, parent2, rng):
    """Copy a slice from parent 1, then fill the gaps in parent 2's order."""
    size = len(parent1)
    start, end = sorted(rng.sample(range(size + 1), 2))
    child = [None] * size
    child[start:end] = parent1[start:end]

    # Read parent 2 from the end of the slice, wrapping to the front.
    remaining = [hole for hole in parent2[end:] + parent2[:end] if hole not in child]
    empty_places = list(range(end, size)) + list(range(start))
    for place, hole in zip(empty_places, remaining):
        child[place] = hole
    return child


def swap_mutation(route, rng):
    """Swap two holes in the route."""
    i, j = rng.sample(range(len(route)), 2)
    route[i], route[j] = route[j], route[i]


def run_ga(seed, settings):
    rng = random.Random(seed)
    evaluator = Evaluator()

    # Step 1: start with random routes.
    population = []
    for _ in range(settings["population"]):
        route = rng.sample(HOLES, len(HOLES))
        population.append((evaluator.measure(route), route))

    while evaluator.has_budget():
        # Step 2: make children by selection, crossover and mutation.
        children = []
        while len(children) < settings["population"] and evaluator.has_budget():
            parent1 = select_parent(population, settings, rng)
            parent2 = select_parent(population, settings, rng)
            if rng.random() < settings["crossover_chance"]:
                child = order_crossover(parent1, parent2, rng)
            else:
                child = parent1.copy()
            if rng.random() < settings["mutation_chance"]:
                swap_mutation(child, rng)
            children.append((evaluator.measure(child), child))

        # Step 3: the shortest routes survive, whether parent or child.
        population = sorted(population + children)[:settings["population"]]

    return evaluator


METHODS = {
    "ACO": (run_aco, ACO_SETTINGS),
    "PSO": (run_pso, PSO_SETTINGS),
    "GA": (run_ga, GA_SETTINGS),
}
COLOURS = {"Baseline": "#555555", "ACO": "#00796B", "PSO": "#C75B12", "GA": "#3F51B5"}


# ============================================================
# 8. TESTS
# ============================================================

def run_tests():
    print("\n--- ROUTE TESTS ---")
    length = route_length(HOLES)
    if round(length, 2) != 1938.44:
        raise AssertionError(f"Expected 1938.44 mm but got {length:.2f} mm")
    print(f"Route 1 to 20: {length:.2f} mm (expected 1938.44) - PASS")

    bad_routes = {
        "Duplicate hole": HOLES[:-1] + [1],  # hole 1 twice, hole 20 missing
        "Missing hole": HOLES[:-1],          # hole 20 missing
    }
    for name, route in bad_routes.items():
        try:
            route_length(route)
        except ValueError as error:
            print(f"{name}: rejected - PASS ({error})")
        else:
            raise AssertionError(f"{name} was not rejected")


# ============================================================
# 9. EXPERIMENT: 3 METHODS x 10 SEEDS = 30 TRIALS
# ============================================================

def run_trials():
    print("\n--- 30 TRIALS ---")
    trials = []
    for method, (run_method, settings) in METHODS.items():
        for seed in SEEDS:
            start = time.perf_counter()
            result = run_method(seed, settings)
            runtime = time.perf_counter() - start

            if result.count != EVALUATIONS_PER_TRIAL:
                raise AssertionError(f"{method} used {result.count} evaluations")
            trials.append({
                "method": method,
                "seed": seed,
                "evaluations": result.count,
                "distance": result.best_length,
                "batch_min": batch_time(result.best_length),
                "on_time": meets_deadline(result.best_length),
                "runtime": runtime,
                "route": result.best_route,
                "history": result.history,
            })
            print(f"{method:<4} seed {seed:>2}: {result.best_length:8.2f} mm, "
                  f"batch {batch_time(result.best_length):6.2f} min, "
                  f"on time: {'yes' if trials[-1]['on_time'] else 'no'}")
    return trials


def summarise(trials):
    print("\n--- SUMMARY (10 trials per method) ---")
    print("Method  Best(mm)  Mean(mm)  SD(mm)  On time  Mean runtime(s)")
    summary = []
    for method in METHODS:
        own_trials = [trial for trial in trials if trial["method"] == method]
        lengths = [trial["distance"] for trial in own_trials]
        row = {
            "method": method,
            "best_mm": min(lengths),
            "mean_mm": statistics.mean(lengths),
            "sample_sd_mm": statistics.stdev(lengths),
            "on_time_out_of_10": sum(trial["on_time"] for trial in own_trials),
            "mean_runtime_s": statistics.mean(trial["runtime"] for trial in own_trials),
        }
        summary.append(row)
        print(f"{method:<6}{row['best_mm']:10.2f}{row['mean_mm']:10.2f}"
              f"{row['sample_sd_mm']:8.2f}{row['on_time_out_of_10']:6}/10"
              f"{row['mean_runtime_s']:12.3f}")
    return summary


def best_trial(trials, method):
    """Shortest route of one method. If seeds tie, take the lowest seed."""
    own_trials = [trial for trial in trials if trial["method"] == method]
    return min(own_trials, key=lambda trial: (round(trial["distance"], 6), trial["seed"]))


def save_csv(filename, rows, columns):
    with open(RESULTS / filename, "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def save_trials(trials):
    rows = [{**trial, "route": " ".join(map(str, trial["route"]))} for trial in trials]
    save_csv("trials.csv", rows, ["method", "seed", "evaluations", "distance",
                                  "batch_min", "on_time", "runtime", "route"])


def load_trials():
    """Read the saved trials, so the animation matches the report."""
    with open(RESULTS / "trials.csv", newline="", encoding="utf-8") as file:
        trials = list(csv.DictReader(file))
    for trial in trials:
        trial["seed"] = int(trial["seed"])
        trial["distance"] = float(trial["distance"])
        trial["route"] = [int(hole) for hole in trial["route"].split()]
    return trials


# ============================================================
# 10. RECOMMENDATION
# ============================================================

def route_text(route):
    return " -> ".join(["H"] + [str(hole) for hole in route] + ["H"])


def print_route_result(name, route):
    length = route_length(route)
    print(f"\n{name}")
    print(f"  Order:    {route_text(route)}")
    print(f"  Distance: {length:.2f} mm")
    print(f"  Board:    {board_time(length):.3f} s")
    print(f"  Batch:    {batch_time(length):.2f} min "
          f"({'on time' if meets_deadline(length) else 'LATE'})")


def recommend(baseline, trials, summary):
    # Choose the most reliable method (lowest mean), then its shortest route.
    method = min(summary, key=lambda row: row["mean_mm"])["method"]
    chosen = best_trial(trials, method)
    old, new = route_length(baseline), chosen["distance"]

    print("\n--- RECOMMENDATION ---")
    print_route_result("Baseline: nearest neighbour", baseline)
    print_route_result(f"Proposed: {method}, seed {chosen['seed']}", chosen["route"])

    print(f"\nChange in distance:   {(new - old) / old * 100:.2f}%")
    print(f"Change in board time: "
          f"{(board_time(new) - board_time(old)) / board_time(old) * 100:.2f}%")
    print(f"Time saved:           {batch_time(old) - batch_time(new):.2f} min per batch")
    print(f"With 6.00 s handling: {batch_time(new, 6.00):.2f} min "
          f"({'on time' if meets_deadline(new, 6.00) else 'LATE'})")
    return chosen


# ============================================================
# 11. GRAPHS
# ============================================================

def plot_convergence(trials, baseline):
    figure, axis = plt.subplots(figsize=(8, 5))
    evaluations = range(1, EVALUATIONS_PER_TRIAL + 1)
    for method in METHODS:
        histories = [trial["history"] for trial in trials if trial["method"] == method]
        mean_best = [statistics.fmean(values) for values in zip(*histories)]
        axis.plot(evaluations, mean_best, label=method, color=COLOURS[method], linewidth=2)
    length = route_length(baseline)
    axis.axhline(length, color=COLOURS["Baseline"], linestyle="--",
                 label=f"Baseline ({length:.2f} mm)")
    axis.set(xlabel="Route evaluations", ylabel="Mean best distance so far (mm)",
             xlim=(0, EVALUATIONS_PER_TRIAL))
    axis.grid(alpha=0.3)
    axis.legend()
    figure.tight_layout()
    figure.savefig(RESULTS / "convergence.png", dpi=200)
    plt.close(figure)


def draw_board(axis):
    """Draw H, the holes and their numbers."""
    # The white box keeps each number readable where a line passes behind it.
    white_box = {"facecolor": "white", "edgecolor": "none", "alpha": 0.8, "pad": 0.5}
    for hole in HOLES:
        x, y = POINTS[hole]
        axis.plot(x, y, "o", color="white", markeredgecolor="#333333", markersize=7, zorder=3)
        label_place = (4, -13) if hole in (8, 11, 18) else (5, 5)  # keep clear of the arrows
        axis.annotate(str(hole), (x, y), xytext=label_place, textcoords="offset points",
                      fontsize=10, bbox=white_box, zorder=6)
    axis.plot(0, 0, "D", color="#B23B00", markersize=8, zorder=3)
    axis.annotate("H", (0, 0), xytext=(9, -5), textcoords="offset points",
                  fontweight="bold", bbox=white_box, zorder=6)
    axis.set(xlim=(-8, 165), ylim=(-8, 185), aspect="equal", xlabel="x (mm)", ylabel="y (mm)")
    axis.grid(alpha=0.2)


def plot_routes(baseline, chosen):
    figure, axes = plt.subplots(1, 2, figsize=(11, 6), sharex=True, sharey=True)
    pictures = [
        ("(a) Baseline: nearest neighbour", baseline, COLOURS["Baseline"]),
        (f"(b) Proposed: {chosen['method']}, seed {chosen['seed']}", chosen["route"],
         COLOURS[chosen["method"]]),
    ]
    for axis, (title, route, colour) in zip(axes, pictures):
        draw_board(axis)
        path = [HOME] + route + [HOME]
        for a, b in zip(path, path[1:]):
            axis.annotate("", xy=POINTS[b], xytext=POINTS[a],
                          arrowprops={"arrowstyle": "->", "color": colour, "linewidth": 1.6})
        length = route_length(route)
        axis.set_title(f"{title}\n{length:.2f} mm, batch {batch_time(length):.2f} min")
    figure.tight_layout()
    figure.savefig(RESULTS / "routes.png", dpi=200)
    plt.close(figure)


# ============================================================
# 12. ANIMATION
# ============================================================

def drill_state(route, clock):
    """Where is the drill after 'clock' seconds of travel and drilling?

    Returns the points reached, the position now, the number of
    holes finished and the distance travelled.
    """
    reached = [HOME]
    travelled = 0
    for number, target in enumerate(route + [HOME]):
        start = reached[-1]
        leg = distance(start, target)
        if clock < leg / SPEED:  # still moving to the target
            part = clock * SPEED / leg
            x1, y1 = POINTS[start]
            x2, y2 = POINTS[target]
            position = (x1 + part * (x2 - x1), y1 + part * (y2 - y1))
            return reached, position, number, travelled + clock * SPEED

        clock -= leg / SPEED
        travelled += leg
        reached.append(target)
        if target != HOME:
            if clock < DRILL_TIME:  # drilling this hole now
                return reached, POINTS[target], number, travelled
            clock -= DRILL_TIME

    return reached, POINTS[HOME], len(route), travelled


def animate():
    try:
        trials = load_trials()
    except FileNotFoundError:
        sys.exit("No saved trials found. Run this first:  python pcb_drilling.py")

    routes = [("Baseline", "Baseline: nearest neighbour", nearest_neighbour())]
    for method in METHODS:
        trial = best_trial(trials, method)
        routes.append((method, f"{method}, seed {trial['seed']}", trial["route"]))

    frames_per_second = 10
    playback_speed = 0.4  # slower than the real machine, so it is easy to follow
    finish_times = [board_time(route_length(route), handling=0) for _, _, route in routes]
    moving_frames = math.ceil(max(finish_times) / playback_speed * frames_per_second)
    total_frames = moving_frames + 2 * frames_per_second  # hold the last picture for 2 s

    figure, axes = plt.subplots(2, 2, figsize=(12.8, 12))
    figure.suptitle(f"One board: travel and drilling, shown at {playback_speed}x speed\n"
                    f"(add {HANDLING_TIME:.0f} s handling per board)")
    panels = []
    for axis, (name, title, route), finish in zip(axes.flat, routes, finish_times):
        draw_board(axis)
        line, = axis.plot([], [], color=COLOURS[name], linewidth=2)
        done, = axis.plot([], [], "o", color=COLOURS[name], markersize=8, zorder=4)
        drill, = axis.plot([], [], "s", color="red", markersize=9, zorder=5)
        panels.append((axis, title, route, finish, line, done, drill))

    def draw_frame(frame):
        clock = frame / frames_per_second * playback_speed
        for axis, title, route, finish, line, done, drill in panels:
            reached, position, holes_done, travelled = drill_state(route, clock)
            path = [POINTS[point] for point in reached] + [position]
            line.set_data(*zip(*path))
            finished = [POINTS[hole] for hole in route[:holes_done]]
            done.set_data(*(zip(*finished) if finished else ([], [])))
            drill.set_data([position[0]], [position[1]])
            status = "  BACK AT H" if clock >= finish else ""
            axis.set_title(f"{title}{status}\nholes {holes_done}/20   "
                           f"{travelled:.2f} mm   {min(clock, finish):.2f} s")

    draw_frame(0)  # add the titles first, so the layout leaves room for them
    figure.tight_layout()
    animation = FuncAnimation(figure, draw_frame, frames=total_frames)
    # MP4 needs the free program ffmpeg. Without it, save a GIF instead.
    has_ffmpeg = shutil.which("ffmpeg") is not None
    output = RESULTS / ("animation.mp4" if has_ffmpeg else "animation.gif")
    print(f"Making {output.name}. Please wait...")
    animation.save(output, writer="ffmpeg" if has_ffmpeg else "pillow",
                   fps=frames_per_second, dpi=90 if has_ffmpeg else 60)
    plt.close(figure)
    print(f"Saved: {output}")


# ============================================================
# 13. TUNING: COMPARE SETTINGS BEFORE THE REAL EXPERIMENT
#     Uses seeds 101-110, so seeds 1-10 stay unseen and fair.
# ============================================================

TUNING_OPTIONS = {
    "ACO": [{"evaporation": e, "distance_weight": d} for e in (0.1, 0.3, 0.5) for d in (2, 3, 5)],
    "PSO": [{"particles": p, "inertia": w} for p in (20, 30, 50) for w in (0.6, 0.72, 0.8)],
    "GA": [{"population": p, "mutation_chance": m} for p in (30, 50, 100) for m in (0.1, 0.3, 0.6)],
}


def tune():
    rows = []
    for method, options in TUNING_OPTIONS.items():
        run_method, settings = METHODS[method]
        print(f"\n{method}")
        for changes in options:
            lengths = [run_method(seed, {**settings, **changes}).best_length
                       for seed in range(101, 111)]
            text = ", ".join(f"{name}={value}" for name, value in changes.items())
            rows.append({"method": method, "settings": text,
                         "mean_mm": statistics.mean(lengths),
                         "sample_sd_mm": statistics.stdev(lengths)})
            print(f"  {text:<40} mean {rows[-1]['mean_mm']:8.2f}   "
                  f"SD {rows[-1]['sample_sd_mm']:6.2f}")
    save_csv("tuning.csv", rows, ["method", "settings", "mean_mm", "sample_sd_mm"])


# ============================================================
# 14. MAIN PROGRAM
# ============================================================

def main():
    longest = (DEADLINE * 60 / BOARDS - board_time(0)) * SPEED
    print("--- TARGET AND INPUTS ---")
    print(f"Python {platform.python_version()}, matplotlib {matplotlib.__version__}")
    print(f"{BOARDS} boards in {DEADLINE} min, so a route must be {longest:.0f} mm or shorter")
    print(f"Speed {SPEED} mm/s, drilling {DRILL_TIME} s/hole, handling {HANDLING_TIME} s/board")
    print(f"Seeds 1 to 10, {EVALUATIONS_PER_TRIAL} evaluations per trial")
    for method, (_, settings) in METHODS.items():
        print(f"{method} settings: {settings}")

    run_tests()
    baseline = nearest_neighbour()
    trials = run_trials()
    summary = summarise(trials)
    chosen = recommend(baseline, trials, summary)

    save_trials(trials)
    save_csv("summary.csv", summary, list(summary[0]))
    plot_convergence(trials, baseline)
    plot_routes(baseline, chosen)
    print(f"\nFiles saved in: {RESULTS}")


if __name__ == "__main__":
    RESULTS.mkdir(exist_ok=True)
    command = sys.argv[1] if len(sys.argv) > 1 else "run"
    commands = {"run": main, "animate": animate, "tune": tune}
    if command not in commands:
        sys.exit(f"Unknown command '{command}'. Use: run, animate or tune")
    commands[command]()
