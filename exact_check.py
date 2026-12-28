"""
KKMM4843 - Extra check: what is the shortest possible route?

ACO, PSO and GA find good routes but cannot prove that a route is the best.
This script finds the true shortest route with the Held-Karp method.
It is only a check. It is not one of the three compared methods.

How to run:  pip install numpy
             python exact_check.py

Idea: a "set" of drilled holes is stored as a binary number.
Bit 0 = hole 1, bit 1 = hole 2, and so on.
best[s, j] = shortest way to leave H, drill every hole in set s, and end at hole j+1.
"""

import numpy as np

from pcb_drilling import DEADLINE, HOLES, HOME, batch_time, distance, route_length

N = len(HOLES)
home_to = np.array([distance(HOME, hole) for hole in HOLES])
between = np.array([[distance(a, b) for b in HOLES] for a in HOLES])

best = np.full((2 ** N, N), np.inf)
for j in range(N):
    best[1 << j, j] = home_to[j]          # routes that drill only one hole

# Count the holes in every set, then grow the sets from 2 holes to 20.
sets = np.arange(2 ** N)
size = sum((sets >> j) & 1 for j in range(N))
for holes_drilled in range(2, N + 1):
    current = sets[size == holes_drilled]
    for j in range(N):
        with_j = current[(current >> j) & 1 == 1]
        before_j = with_j ^ (1 << j)      # the same set without hole j+1
        best[with_j, j] = (best[before_j] + between[:, j]).min(axis=1)

# Close the route at H, then walk backwards to recover the order.
all_holes = 2 ** N - 1
j = int((best[all_holes] + home_to).argmin())
route, remaining = [HOLES[j]], all_holes ^ (1 << j)
while remaining:
    j = int((best[remaining] + between[:, j]).argmin())
    route.append(HOLES[j])
    remaining ^= 1 << j

length = route_length(route)
print("Shortest possible route:", " -> ".join(["H", *map(str, route), "H"]))
print(f"Distance: {length:.2f} mm")
for handling in (5.00, 6.00):
    minutes = batch_time(length, handling)
    print(f"Batch time with {handling:.2f} s handling: {minutes:.2f} min "
          f"({'on time' if minutes <= DEADLINE else 'LATE'})")
