---
title: "LiDAR race car"
year: 2026
role: "Solo build: C++"
status: "Working simulation"
summary: "Simulated race cars that find their own way around a track, using only a laser scan and their wheel speed."
stack: ["C++20", "CMake", "raylib", "doctest"]
order: 4
---

This is a simulation, not a physical car. I built it with Claude Code, as one of 25 students chosen for a Miami University cohort that builds with it.

## Problem

A self-driving car has to decide when to turn, when to brake and how to get past the car in front, working only from what its sensors tell it. I wanted to build that decision-making from scratch and be able to watch it think.

## What I built

- A simulated 2D LiDAR, which is a spinning laser that measures the distance to everything around it: 720 readings, 15 times a second
- The "brain" that turns each scan into steering and braking, and decides when to overtake
- Races with one to eight cars, where each car sees the others only as laser returns
- A live window that draws the scan and the reason behind each decision
- Tests that send a car around every track for three clean laps, and a race runner that fails if any car crashes
- A study of 720 simulated races to see what causes crashes

Then I used the simulator to tune the car. The best settings made laps 14% faster on two tracks (21.8 seconds down to 18.8), with no crashes in 60 check runs on a noisier sensor.

The brain never sees the simulator's own data. That way a real sensor and motor could replace the simulated ones later.

## What it shows

I can break a hard problem into parts, test each one, and measure whether a change made things better instead of guessing.
