<p align="center"><a href="https://ifanshmy.github.io/pcb-drilling-aco/"><img src="images/hero.jpg" width="100%" alt="3D drilling machine with the question: can one machine drill 480 boards in two hours?"></a></p>

<p align="center"><a href="https://ifanshmy.github.io/pcb-drilling-aco/"><b>🕹️ Explore it in 3D</b></a> &nbsp;·&nbsp; <a href="KKMM4843_Report.pdf"><b>📄 Report</b></a> &nbsp;·&nbsp; <a href="pcb_drilling.py"><b>🐍 Code</b></a> &nbsp;·&nbsp; <a href="results/trials.csv"><b>📊 All 30 trials</b></a></p>

## The problem

<table><tr>
<td width="50%"><img src="images/drill.gif" width="100%" alt="A drill cutting into a circuit board"></td>
<td>

**480 boards. 20 holes each. 120 minutes.**

| Time for one board | |
|---|---:|
| Available | 15 s |
| Drilling | − 4 s |
| Handling | − 5 s |
| **Left for travel** | **6 s = 900 mm** |

Only the drilling **order** can change.

</td></tr></table>

## Guess first: which one wins?

<img src="images/race.gif" width="100%" alt="Four machines drill the same board at the same speed">

<details>
<summary><b>👉 Click for the answer</b></summary>
<br>

| | Travel per board | 480 boards | Trials on time |
|---|---:|---:|---:|
| 🥇 **ACO**, seed 4 | **794.85 mm** | **114.39 min** ✅ | **10 / 10** |
| 🥈 GA, seed 10 | 836.15 mm | 116.59 min ✅ | 4 / 10 |
| 🥉 PSO, seed 7 | 923.66 mm | 121.26 min ❌ | 0 / 10 |
| Factory rule (nearest hole) | 1044.19 mm | 127.69 min ❌ | – |

ACO travels **23.88% less** than the factory rule and saves **13.30 minutes**. A separate exact check found the same 794.85 mm, so no shorter route exists for this board.

</details>

## Watch them search

These clips replay the real best run of each method.

### 🐜 ACO: ants follow the trail

<img src="images/aco.gif" width="100%" alt="Pheromone lines get brighter on the best path">

<details><summary>How it works</summary>

Ants prefer near holes and edges with more pheromone. Short routes add more pheromone, and old pheromone evaporates.

`20 ants` `pheromone weight 1` `distance weight 3` `evaporation 0.1`

</details>

### 🔢 PSO: sort the numbers

<img src="images/pso.gif" width="100%" alt="Numbered tiles slide along a line from low to high">

<details><summary>How it works</summary>

Every hole gets a number. Sorting the numbers gives the drilling order. The numbers move towards the best routes found so far.

`20 particles` `inertia 0.8` `personal pull 1.49` `global pull 1.49`

</details>

### 🧬 GA: mix two parents

<img src="images/ga.gif" width="100%" alt="Two parent routes combine into a child route">

<details><summary>How it works</summary>

A child keeps a slice of parent 1 and fills the gaps in the order of parent 2. Sometimes two holes swap. The shortest routes survive.

`population 50` `tournament 3` `crossover 0.9` `mutation 0.6`

</details>

## Was it luck? Ten runs each

<img src="images/learning.gif" width="100%" alt="ACO drops below the 900 mm limit first and stays there">

<details><summary>See the statistics</summary>
<br>

| | Best (mm) | Mean (mm) | SD (mm) |
|---|---:|---:|---:|
| ACO | 794.85 | 795.64 | 0.93 |
| GA | 836.15 | 904.61 | 55.43 |
| PSO | 923.66 | 1048.70 | 119.50 |

Seeds 1–10, exactly 3000 route evaluations per trial.

</details>

## One full shift

<img src="images/shift.gif" width="100%" alt="After two hours the factory rule has 451 boards and ACO has 480">

## What could still go wrong?

<img src="images/handling.gif" width="100%" alt="Handling grows from 5 to 6 seconds and the order becomes late">

At 6 s of handling, even ACO is 2.39 min late. The limit is **5.70 s**.

<details><summary>What the model leaves out</summary>

The drill moves at a constant speed here. A real machine must speed up and slow down, so test it before promising a delivery time.

</details>

## Look closer

<details><summary>🗺️ The two routes, hole by hole</summary>
<br>
<img src="results/routes.png" width="100%" alt="Factory route with crossings beside the ACO route without crossings">

**Factory:** H 4 9 13 15 17 19 16 14 10 8 5 3 6 1 11 12 7 2 18 20 H

**ACO:** H 4 9 13 15 17 19 16 20 18 12 7 2 5 8 10 14 11 6 3 1 H

</details>

<details><summary>💻 Run it yourself</summary>

```
pip install matplotlib numpy
python pcb_drilling.py            # tests, 30 trials, tables and graphs
python pcb_drilling.py animate    # drilling animation
python pcb_drilling.py tune       # comparison of settings
python exact_check.py             # shortest possible route
```

</details>

<details><summary>📁 What is in this repository</summary>

- `pcb_drilling.py`, `exact_check.py`: the Python code
- `results/`: trial records and graphs
- `simulation_source/`: source code of the 3D simulation (Three.js)
- `index.html`: the website in one file, works offline

</details>

---

<sub>Generative AI (Claude, Anthropic) was used to write most of the Python program, the 3D simulation, the website and the draft of the report. Coursework for KKMM4843 Artificial Intelligence in Manufacturing, Universiti Kebangsaan Malaysia.</sub>
